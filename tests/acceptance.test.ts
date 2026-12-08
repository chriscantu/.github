import { describe, expect, test } from "bun:test";
import { checkAcceptance, findLinkedIssues, hasAcceptanceCriteria } from "../src/acceptance.ts";

const filled = "## Summary\nx\n\n## ACCEPTANCE CRITERIA\n\n<!-- One line per requirement. -->\n\n- Sync opens one PR per repo\n\n## Test Plan\n- [ ]\n";
const emptyTemplate = "## ACCEPTANCE CRITERIA\n\n<!-- One line per requirement. -->\n\n- \n\n## Test Plan\n- [ ] run it\n";

describe("R6 acceptance criteria detection", () => {
  test("R6: filled section passes", () => {
    expect(hasAcceptanceCriteria(filled)).toBe(true);
  });

  test("R6: empty template bullet fails", () => {
    expect(hasAcceptanceCriteria(emptyTemplate)).toBe(false);
  });

  test("R6: bullets under a later heading do not count", () => {
    expect(hasAcceptanceCriteria("## Acceptance criteria\n\n## Test Plan\n- [ ] something\n")).toBe(false);
  });

  test("R6: heading match ignores case and level; checkbox bullets count", () => {
    expect(hasAcceptanceCriteria("### acceptance Criteria\n- [ ] Report lists drift\n")).toBe(true);
  });

  test("R6: a plain, bold, or colon label line counts like a heading", () => {
    for (const label of ["ACCEPTANCE CRITERIA", "**ACCEPTANCE CRITERIA**", "**Acceptance criteria:**", "Acceptance criteria:"]) {
      expect(hasAcceptanceCriteria(`**AS A** maintainer\n\n${label}\n\n- Only the name changes\n`)).toBe(true);
    }
  });

  test("R6: a sentence that mentions acceptance criteria is not a label", () => {
    expect(hasAcceptanceCriteria("This meets the acceptance criteria below\n- something\n")).toBe(false);
  });

  test("R6: a bold label line ends the section, so its bullets do not count", () => {
    expect(hasAcceptanceCriteria("ACCEPTANCE CRITERIA\n\n**Test Plan**\n- [ ] run it\n")).toBe(false);
  });

  test("R6: bullet inside an HTML comment does not count", () => {
    expect(hasAcceptanceCriteria("## Acceptance criteria\n<!--\n- example\n-->\n")).toBe(false);
  });
});

describe("R6 linked issues", () => {
  test("R6: finds same-repo and cross-repo references", () => {
    const refs = findLinkedIssues("Closes #12\nre chriscantu/.github#3\nFixes: #4\nsee #99", "chriscantu/app");
    expect(refs).toEqual([
      { repo: "chriscantu/app", number: 12 },
      { repo: "chriscantu/.github", number: 3 },
      { repo: "chriscantu/app", number: 4 },
    ]);
  });

  test("R6: a word ending in 're' is not a link keyword", () => {
    expect(findLinkedIssues("before #5", "o/r")).toEqual([]);
  });
});

describe("R6 decision", () => {
  const base = { repo: "o/r", fetchIssueBody: async () => null as string | null };

  test("R6: filled PR body passes", async () => {
    expect((await checkAcceptance({ ...base, author: "me", body: filled })).ok).toBe(true);
  });

  test("R6: empty PR body with no linked issue fails", async () => {
    expect((await checkAcceptance({ ...base, author: "me", body: emptyTemplate })).ok).toBe(false);
  });

  test("R6: criteria only in a linked issue passes", async () => {
    const result = await checkAcceptance({
      ...base,
      author: "me",
      body: `${emptyTemplate}\nCloses #7`,
      fetchIssueBody: async (ref) => (ref.number === 7 ? filled : null),
    });
    expect(result.ok).toBe(true);
  });

  test("R6: cross-repo linked issue passes", async () => {
    const result = await checkAcceptance({
      ...base,
      author: "me",
      body: "Re chriscantu/.github#2",
      fetchIssueBody: async (ref) => (ref.repo === "chriscantu/.github" ? filled : null),
    });
    expect(result.ok).toBe(true);
  });

  test("R6: unreadable linked issue fails", async () => {
    expect((await checkAcceptance({ ...base, author: "me", body: "Closes #8" })).ok).toBe(false);
  });

  test("R6: Dependabot passes without criteria", async () => {
    expect((await checkAcceptance({ ...base, author: "dependabot[bot]", body: "" })).ok).toBe(true);
  });

  test("R6: null body fails", async () => {
    expect((await checkAcceptance({ ...base, author: "me", body: null })).ok).toBe(false);
  });
});
