// Usage: bun run sync [--repo <name>]
// Opens or updates one PR per out-of-date repo. Never pushes to a default branch.
import { GhCli } from "./github.ts";
import { gitHead, loadConfig, loadSource, sourceIsDirty } from "./source.ts";
import { syncRepo } from "./sync-repo.ts";

if (sourceIsDirty()) {
  console.error("sync/ or config.json has uncommitted changes. Commit them first so the PRs name the right version.");
  process.exit(1);
}

const config = await loadConfig();
const only = process.argv.includes("--repo") ? process.argv[process.argv.indexOf("--repo") + 1] : undefined;
const repos = only ? config.repos.filter((name) => name === only) : config.repos;
if (repos.length === 0) {
  console.error(`Unknown repo: ${only}. Add it to config.json first.`);
  process.exit(1);
}

const source = await loadSource(gitHead());
const gh = new GhCli();
let failed = false;

for (const name of repos) {
  const repo = `${config.owner}/${name}`;
  try {
    console.log(`${repo}: ${await syncRepo(gh, repo, source)}`);
  } catch (error) {
    failed = true;
    console.error(`${repo}: FAILED ${(error as Error).message}`);
  }
}

process.exit(failed ? 1 : 0);
