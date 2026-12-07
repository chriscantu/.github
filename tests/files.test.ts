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

  test("R3: STANDARDS.md has all six rule headings", async () => {
    const standards = await read("sync/STANDARDS.md");
    for (const heading of [
      "Acceptance criteria",
      "Deterministic",
      "Self-documenting",
      "DRY",
      "Follows the existing architecture",
      "SOLID",
    ]) {
      expect(standards).toMatch(new RegExp(`^## \\d\\. ${heading}$`, "m"));
    }
  });
});
