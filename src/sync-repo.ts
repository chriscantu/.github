import type { Change, GitHub } from "./github.ts";
import { pathsToRead, planChanges, type Source } from "./plan.ts";

export const BRANCH_PREFIX = "standards/sync-";
const SOURCE_REPO = "chriscantu/.github";

export type SyncResult = "in-sync" | "opened" | "updated" | "pr-current";

async function changesAt(gh: GitHub, repo: string, source: Source, ref: string): Promise<Change[]> {
  const paths = pathsToRead(source);
  const contents = await Promise.all(paths.map((path) => gh.readFile(repo, path, ref)));
  const byPath = new Map(paths.map((path, i) => [path, contents[i] ?? null]));
  return planChanges(source, (path) => byPath.get(path) ?? null);
}

async function ensureLabels(gh: GitHub, repo: string, source: Source): Promise<void> {
  const existing = new Set(await gh.listLabels(repo));
  for (const label of source.labels) {
    if (!existing.has(label.name)) await gh.createLabel(repo, label);
  }
}

function prBody(source: Source, changes: Change[]): string {
  const short = source.sha.slice(0, 7);
  const list = changes.map((c) => `- \`${c.path}\` ${c.content === null ? "deleted" : "written"}`).join("\n");
  return `## Summary

Syncs the shared standards from ${SOURCE_REPO}@${short}.

## User Story

**AS A** maintainer
**I WANT TO** have this repo use the shared issue templates, coding standards, and review checks
**SO THAT** every repo follows the same rules without hand-copying

## ACCEPTANCE CRITERIA

- Every synced file matches ${SOURCE_REPO}@${short}
- \`CLAUDE.md\` imports \`STANDARDS.md\`
- After merge, \`bun run drift\` in ${SOURCE_REPO} shows this repo's file cells as \`match\`

## Changes

${list}

## Test Plan

- [ ] Review each deleted file and confirm nothing repo-specific is lost
- [ ] After merge, run \`bun run drift\` in ${SOURCE_REPO}
`;
}

export async function syncRepo(gh: GitHub, repo: string, source: Source): Promise<SyncResult> {
  await ensureLabels(gh, repo, source);
  const message = `Sync shared standards from ${SOURCE_REPO}@${source.sha.slice(0, 7)}`;

  const openPr = await gh.findOpenPr(repo, BRANCH_PREFIX);
  if (openPr) {
    const changes = await changesAt(gh, repo, source, openPr.branch);
    if (changes.length === 0) return "pr-current";
    const head = await gh.branchHead(repo, openPr.branch);
    await gh.moveBranch(repo, openPr.branch, await gh.commit(repo, head, changes, message));
    return "updated";
  }

  const base = await gh.defaultBranch(repo);
  const changes = await changesAt(gh, repo, source, base);
  if (changes.length === 0) return "in-sync";

  const branch = `${BRANCH_PREFIX}${source.sha.slice(0, 7)}`;
  const head = await gh.branchHead(repo, base);
  await gh.createBranch(repo, branch, await gh.commit(repo, head, changes, message));
  await gh.openPr(repo, { branch, base, title: message, body: prBody(source, changes) });
  return "opened";
}
