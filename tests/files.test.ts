import { describe, expect, test } from "bun:test";

const read = (path: string) => Bun.file(new URL(`../${path}`, import.meta.url)).text();

describe("shared files", () => {
  test("R1: both issue templates include an acceptance criteria section", async () => {
    for (const name of ["story", "bug"]) {
      expect(await read(`sync/.github/ISSUE_TEMPLATE/${name}.md`)).toMatch(/^## Acceptance criteria$/m);
    }
  });

  test("R2: PR template keeps ACCEPTANCE CRITERIA and Test Plan", async () => {
    const template = await read("sync/.github/pull_request_template.md");
    expect(template).toMatch(/^## ACCEPTANCE CRITERIA$/m);
    expect(template).toMatch(/^## Test Plan$/m);
  });

  test("R3: STANDARDS.md has all eight rule headings in order", async () => {
    const standards = await read("sync/STANDARDS.md");
    CHECKS.forEach((heading, i) => {
      expect(standards).toMatch(new RegExp(`^## ${i + 1}\\. ${heading}$`, "m"));
    });
  });

  test("R5: review prompt asks for the same eight sections", async () => {
    const workflow = await read(".github/workflows/standards-review.yml");
    CHECKS.forEach((heading, i) => {
      expect(workflow).toMatch(new RegExp(`^\\s*### ${i + 1}\\. ${heading}$`, "m"));
    });
  });

  test("R5: Claude writes the review but a script posts it, with a one-line form for clean PRs", async () => {
    const workflow = await read(".github/workflows/standards-review.yml");
    expect(workflow).not.toContain("gh pr comment");
    expect(workflow).toContain("run: bun .standards/src/post-review.ts");
    expect(workflow).toMatch(new RegExp(`^\\s*All ${CHECKS.length} checks passed\\.`, "m"));
  });
  test("R5: a PR body edit re-runs the review, a title-only edit does not", async () => {
    const workflow = await read(".github/workflows/standards-review.yml");
    const reviewIf = workflow.match(/^  review:\n(?:\s*#.*\n)*\s*if: (.+)$/m)?.[1] ?? "";
    expect(reviewIf).toContain("github.event.action != 'edited' || github.event.changes.body");
  });
});

const CHECKS = [
  "Acceptance criteria",
  "Deterministic",
  "Self-documenting",
  "DRY",
  "Follows the existing architecture",
  "SOLID",
  "No silent failures",
  "Test coverage",
];
