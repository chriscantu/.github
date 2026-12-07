// GitHub Actions entry point for the acceptance-criteria check (SPEC R6).
// Reads the pull_request event and exits 1 when no criteria are found.
import { checkAcceptance, type IssueRef } from "./acceptance.ts";

type PullRequestEvent = {
  pull_request: { body: string | null; user: { login: string } };
  repository: { full_name: string };
};

async function fetchIssueBody(ref: IssueRef): Promise<string | null> {
  const response = await fetch(`https://api.github.com/repos/${ref.repo}/issues/${ref.number}`, {
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json" },
  });
  if (!response.ok) return null;
  const issue = (await response.json()) as { body: string | null };
  return issue.body;
}

const eventPath = process.env.GITHUB_EVENT_PATH;
if (!eventPath) throw new Error("GITHUB_EVENT_PATH is not set; run this inside GitHub Actions.");

const event = (await Bun.file(eventPath).json()) as PullRequestEvent;
const result = await checkAcceptance({
  author: event.pull_request.user.login,
  body: event.pull_request.body,
  repo: event.repository.full_name,
  fetchIssueBody,
});

console.log(result.reason);
if (!result.ok) process.exit(1);
