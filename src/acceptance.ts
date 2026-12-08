// Deterministic acceptance-criteria gate (SPEC R6). No LLM: the same PR body
// and linked issues always give the same verdict.

export type IssueRef = { repo: string; number: number };

export type AcceptanceInput = {
  author: string;
  body: string | null;
  repo: string;
  fetchIssueBody: (ref: IssueRef) => Promise<string | null>;
};

export type AcceptanceResult = { ok: boolean; reason: string };

// The section starts at a Markdown heading or at a line holding only the label
// (plain, bold, or with a colon), since PR bodies often use bold labels.
const HEADING = /^(?:#{1,6}\s*)?(?:\*\*)?acceptance criteria:?(?:\*\*)?:?$/i;
const ANY_HEADING = /^#{1,6}\s/;
const BOLD_LABEL_LINE = /^\*\*[^*]+\*\*:?$/;
const FILLED_BULLET = /^\s*[-*]\s+(\[[ xX]\]\s+)?\S/;
const LINK = /(?:^|[^\w])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|re)\s*:?\s+([\w.-]+\/[\w.-]+)?#(\d+)/gi;
const DEPENDABOT = "dependabot[bot]";

function stripComments(markdown: string): string {
  return markdown.replace(/<!--[\s\S]*?-->/g, "");
}

export function hasAcceptanceCriteria(markdown: string): boolean {
  let inSection = false;
  for (const line of stripComments(markdown).split("\n")) {
    if (HEADING.test(line.trim())) {
      inSection = true;
      continue;
    }
    if (ANY_HEADING.test(line) || BOLD_LABEL_LINE.test(line.trim())) {
      inSection = false;
      continue;
    }
    if (inSection && FILLED_BULLET.test(line)) return true;
  }
  return false;
}

export function findLinkedIssues(body: string, currentRepo: string): IssueRef[] {
  return [...body.matchAll(LINK)].map((match) => ({
    repo: match[1] ?? currentRepo,
    number: Number(match[2]),
  }));
}

export async function checkAcceptance(input: AcceptanceInput): Promise<AcceptanceResult> {
  if (input.author === DEPENDABOT) return { ok: true, reason: "Dependabot PRs are exempt." };

  const body = input.body ?? "";
  if (hasAcceptanceCriteria(body)) return { ok: true, reason: "PR body has acceptance criteria." };

  for (const ref of findLinkedIssues(body, input.repo)) {
    const issueBody = await input.fetchIssueBody(ref);
    if (issueBody && hasAcceptanceCriteria(issueBody)) {
      return { ok: true, reason: `Linked issue ${ref.repo}#${ref.number} has acceptance criteria.` };
    }
  }

  return {
    ok: false,
    reason:
      "No acceptance criteria found. Add at least one bullet under an 'Acceptance criteria' heading or label line (for example '## Acceptance criteria' or '**ACCEPTANCE CRITERIA**') in the PR body, or link an issue that has one (Closes #N / Re owner/repo#N).",
  };
}
