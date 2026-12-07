import type { GitHub } from "./github.ts";
import { CLAUDE_FILE, ensureClaudeImport, type Source } from "./plan.ts";

export type Cell = "match" | "differs" | "missing" | "ok";
export type DriftRow = { repo: string; cells: Record<string, Cell> };

export const rowIsClean = (row: DriftRow) => Object.values(row.cells).every((cell) => cell === "match" || cell === "ok");

function fileCell(actual: string | null, expected: string): Cell {
  if (actual === null) return "missing";
  return actual === expected ? "match" : "differs";
}

export async function driftRow(gh: GitHub, repo: string, source: Source): Promise<DriftRow> {
  const base = await gh.defaultBranch(repo);
  const read = (path: string) => gh.readFile(repo, path, base);
  const cells: Record<string, Cell> = {};

  for (const [path, expected] of source.files) cells[path] = fileCell(await read(path), expected);

  cells["claude-import"] = ensureClaudeImport(await read(CLAUDE_FILE)) === null ? "ok" : "missing";
  cells["token-secret"] = (await gh.listSecretNames(repo)).includes(source.tokenSecret) ? "ok" : "missing";

  const labels = new Set(await gh.listLabels(repo));
  cells.labels = source.labels.every((label) => labels.has(label.name)) ? "ok" : "missing";

  const stale = await Promise.all(source.remove.map(read));
  cells["stale-files"] = stale.some((content) => content !== null) ? "differs" : "ok";

  return { repo, cells };
}
