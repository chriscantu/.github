// Pure planning: given what the source wants and what a repo has, list the
// file changes that bring the repo in line. No I/O, so it is easy to test.
import type { Change, Label } from "./github.ts";

export const CLAUDE_FILE = "CLAUDE.md";
export const IMPORT_LINE = "@STANDARDS.md";

export type Source = {
  files: Map<string, string>;
  remove: string[];
  labels: Label[];
  tokenSecret: string;
  sha: string;
};

/** Returns the new CLAUDE.md content, or null when it already imports the standards. */
export function ensureClaudeImport(current: string | null): string | null {
  if (current === null) return `${IMPORT_LINE}\n`;
  if (current.split("\n").some((line) => line.trim() === IMPORT_LINE)) return null;
  return `${current.trimEnd()}\n\n${IMPORT_LINE}\n`;
}

/** Every path whose current content planChanges needs to see. */
export function pathsToRead(source: Source): string[] {
  return [...source.files.keys(), ...source.remove, CLAUDE_FILE];
}

export function planChanges(source: Source, current: (path: string) => string | null): Change[] {
  const changes: Change[] = [];
  for (const [path, content] of source.files) {
    if (current(path) !== content) changes.push({ path, content });
  }
  for (const path of source.remove) {
    if (current(path) !== null) changes.push({ path, content: null });
  }
  const claude = ensureClaudeImport(current(CLAUDE_FILE));
  if (claude !== null) changes.push({ path: CLAUDE_FILE, content: claude });
  return changes;
}
