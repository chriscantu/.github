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
