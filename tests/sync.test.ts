import { describe, expect, test } from "bun:test";
import { hasAcceptanceCriteria } from "../src/acceptance.ts";
import { CLAUDE_FILE, IMPORT_LINE, ensureClaudeImport, planChanges, type Source } from "../src/plan.ts";
import { driftRow, rowIsClean } from "../src/drift-row.ts";
import { syncRepo } from "../src/sync-repo.ts";
import { FakeGitHub } from "./fake-github.ts";

const source: Source = {
  files: new Map([
    ["STANDARDS.md", "# Standards\n"],
    [".github/pull_request_template.md", "## Acceptance criteria\n- \n"],
  ]),
  remove: [".github/ISSUE_TEMPLATE/bug_report.md"],
  labels: [
    { name: "bug", color: "d73a4a", description: "Broken" },
    { name: "story", color: "0e8a16", description: "New" },
  ],
  tokenSecret: "CLAUDE_CODE_OAUTH_TOKEN",
  sha: "abcdef1234567",
};

const inSync = {
  "STANDARDS.md": "# Standards\n",
  ".github/pull_request_template.md": "## Acceptance criteria\n- \n",
  "CLAUDE.md": `# App\n\n${IMPORT_LINE}\n`,
};

describe("R4 CLAUDE.md import", () => {
  test("R4: creates a one-line CLAUDE.md when missing", () => {
    expect(ensureClaudeImport(null)).toBe(`${IMPORT_LINE}\n`);
  });

  test("R4: appends the line without changing existing content", () => {
    expect(ensureClaudeImport("# App\n\nRules here.\n")).toBe(`# App\n\nRules here.\n\n${IMPORT_LINE}\n`);
  });

  test("R4: leaves a file that already imports untouched", () => {
    expect(ensureClaudeImport(`# App\n${IMPORT_LINE}\n`)).toBeNull();
  });
});

describe("R12 removals", () => {
  test("R12: deletes only listed files that exist", () => {
    const repoFiles = new Map([
      [".github/ISSUE_TEMPLATE/bug_report.md", "old"],
      [".github/ISSUE_TEMPLATE/custom.md", "keep me"],
    ]);
    const changes = planChanges(source, (path) => repoFiles.get(path) ?? null);
    const deletions = changes.filter((c) => c.content === null).map((c) => c.path);
    expect(deletions).toEqual([".github/ISSUE_TEMPLATE/bug_report.md"]);
  });

  test("R12: config removal list shares no path with sync/", async () => {
    const { loadSource } = await import("../src/source.ts");
    const real = await loadSource("abc");
    for (const path of real.remove) expect(real.files.has(path)).toBe(false);
    expect(real.files.has(CLAUDE_FILE)).toBe(false);
  });
});

describe("R8 sync", () => {
  test("R8: in-sync repo gets no branch, commit, or PR", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", inSync, { labels: ["bug", "story"] });
    expect(await syncRepo(gh, "o/app", source)).toBe("in-sync");
    expect(gh.calls.filter((c) => !c.startsWith("listSecretNames"))).toEqual([]);
  });

  test("R8: out-of-date repo gets one PR on a sync branch and main is untouched", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", { "CLAUDE.md": "# App\n" }, { labels: ["bug", "story"] });
    expect(await syncRepo(gh, "o/app", source)).toBe("opened");

    expect(gh.filesAt("o/app", "main").get("STANDARDS.md")).toBeUndefined();
    const branch = gh.filesAt("o/app", "standards/sync-abcdef1");
    expect(branch.get("STANDARDS.md")).toBe("# Standards\n");
    expect(branch.get("CLAUDE.md")).toBe(`# App\n\n${IMPORT_LINE}\n`);
    expect(gh.repo("o/app").prs).toHaveLength(1);
    expect(gh.calls.some((c) => c.startsWith("moveBranch o/app main"))).toBe(false);
  });

  test("R8: sync PR body carries its own acceptance criteria", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", {}, { labels: ["bug", "story"] });
    await syncRepo(gh, "o/app", source);
    expect(hasAcceptanceCriteria(gh.repo("o/app").prs[0]!.body)).toBe(true);
  });

  test("R8: running twice opens one PR", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", {}, { labels: ["bug", "story"] });
    await syncRepo(gh, "o/app", source);
    expect(await syncRepo(gh, "o/app", source)).toBe("pr-current");
    expect(gh.repo("o/app").prs).toHaveLength(1);
  });

  test("R8: a newer source updates the open PR's branch instead of opening another", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", {}, { labels: ["bug", "story"] });
    await syncRepo(gh, "o/app", source);
    const newer = { ...source, sha: "9999999aaaa", files: new Map([...source.files, ["STANDARDS.md", "# v2\n"]]) };
    expect(await syncRepo(gh, "o/app", newer)).toBe("updated");
    expect(gh.repo("o/app").prs).toHaveLength(1);
    expect(gh.filesAt("o/app", "standards/sync-abcdef1").get("STANDARDS.md")).toBe("# v2\n");
  });
});

describe("R10 labels", () => {
  test("R10: creates only missing labels and never deletes", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", inSync, { labels: ["bug", "wontfix"] });
    await syncRepo(gh, "o/app", source);
    expect(gh.calls.filter((c) => c.startsWith("createLabel"))).toEqual(["createLabel o/app story"]);
    expect(gh.repo("o/app").labels).toContain("wontfix");
  });
});

describe("R9 / R11 drift", () => {
  test("R9: clean repo has every cell match/ok", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", inSync, { labels: ["bug", "story"], secrets: ["CLAUDE_CODE_OAUTH_TOKEN"] });
    const row = await driftRow(gh, "o/app", source);
    expect(rowIsClean(row)).toBe(true);
  });

  test("R9: differing, missing, and stale files are reported", async () => {
    const gh = new FakeGitHub();
    gh.addRepo(
      "o/app",
      { "STANDARDS.md": "# edited\n", ".github/ISSUE_TEMPLATE/bug_report.md": "old", "CLAUDE.md": "# App\n" },
      { labels: ["bug"], secrets: [] },
    );
    const row = await driftRow(gh, "o/app", source);
    expect(row.cells).toEqual({
      "STANDARDS.md": "differs",
      ".github/pull_request_template.md": "missing",
      "claude-import": "missing",
      "token-secret": "missing",
      labels: "missing",
      "stale-files": "differs",
    });
    expect(rowIsClean(row)).toBe(false);
  });

  test("R11: drift reads only secret names, never values", async () => {
    const gh = new FakeGitHub();
    gh.addRepo("o/app", inSync, { secrets: [] });
    await driftRow(gh, "o/app", source);
    const secretCalls = gh.calls.filter((c) => /secret/i.test(c));
    expect(secretCalls).toEqual(["listSecretNames o/app"]);
  });
});
