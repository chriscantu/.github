import type { Label } from "./github.ts";
import type { Source } from "./plan.ts";

type Config = { owner: string; repos: string[]; labels: Label[]; remove: string[]; tokenSecret: string };

const root = new URL("../", import.meta.url).pathname;

export async function loadConfig(): Promise<Config> {
  return Bun.file(`${root}config.json`).json();
}

/** Reads every file under sync/, keyed by the path it gets in a target repo. */
export async function loadSource(sha: string): Promise<Source> {
  const config = await loadConfig();
  const files = new Map<string, string>();
  const paths = await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: `${root}sync`, dot: true, onlyFiles: true }));
  for (const path of paths.sort()) files.set(path, await Bun.file(`${root}sync/${path}`).text());
  return { files, remove: config.remove, labels: config.labels, tokenSecret: config.tokenSecret, sha };
}

export function gitHead(): string {
  return Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: root }).stdout.toString().trim();
}

/** True when sync/ or config.json has uncommitted edits, so HEAD would mislabel them. */
export function sourceIsDirty(): boolean {
  return Bun.spawnSync(["git", "status", "--porcelain", "sync", "config.json"], { cwd: root }).stdout.toString().trim() !== "";
}
