// Usage: bun run drift
// Prints one row per repo and exits 1 if any repo differs from the source.
import { driftRow, rowIsClean, type DriftRow } from "./drift-row.ts";
import { GhCli } from "./github.ts";
import { gitHead, loadConfig, loadSource } from "./source.ts";

const config = await loadConfig();
const source = await loadSource(gitHead());
const gh = new GhCli();
// One repo at a time: parallel requests across every repo trip GitHub's secondary rate limits.
const rows: DriftRow[] = [];
for (const name of config.repos) rows.push(await driftRow(gh, `${config.owner}/${name}`, source));

const columns = Object.keys(rows[0]?.cells ?? {});
console.table(Object.fromEntries(rows.map((row) => [row.repo, row.cells])), columns);

const missingToken = rows.filter((row) => row.cells["token-secret"] === "missing");
if (missingToken.length > 0) {
  console.log("\nSet the review token (paste it when prompted):");
  for (const row of missingToken) console.log(`  gh secret set ${source.tokenSecret} -R ${row.repo}`);
}

process.exit(rows.every(rowIsClean) ? 0 : 1);
