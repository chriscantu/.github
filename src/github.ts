// The GitHub operations sync and drift need, plus an implementation that
// shells out to the `gh` CLI so it reuses your existing login.

export type Change = { path: string; content: string | null }; // null deletes the file
export type Label = { name: string; color: string; description: string };
export type OpenPr = { number: number; branch: string };

export interface GitHub {
  defaultBranch(repo: string): Promise<string>;
  branchHead(repo: string, branch: string): Promise<string>;
  readFile(repo: string, path: string, ref: string): Promise<string | null>;
  listLabels(repo: string): Promise<string[]>;
  createLabel(repo: string, label: Label): Promise<void>;
  listSecretNames(repo: string): Promise<string[]>;
  findOpenPr(repo: string, branchPrefix: string): Promise<OpenPr | null>;
  commit(repo: string, parent: string, changes: Change[], message: string): Promise<string>;
  createBranch(repo: string, branch: string, sha: string): Promise<void>;
  moveBranch(repo: string, branch: string, sha: string): Promise<void>;
  openPr(repo: string, pr: { branch: string; base: string; title: string; body: string }): Promise<number>;
}

class GhError extends Error {}

async function gh(args: string[], input?: unknown): Promise<string> {
  const proc = Bun.spawn(["gh", ...args], {
    stdin: input === undefined ? "ignore" : new Blob([JSON.stringify(input)]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new GhError(`gh ${args.join(" ")} failed: ${stderr.trim()}`);
  return stdout;
}

const api = (path: string, ...flags: string[]) => gh(["api", path, ...flags]);
const send = (method: string, path: string, body: unknown) => gh(["api", path, "--method", method, "--input", "-"], body);
const lines = (text: string) => text.split("\n").filter((line) => line.length > 0);
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

export class GhCli implements GitHub {
  async defaultBranch(repo: string) {
    return (await api(`repos/${repo}`, "--jq", ".default_branch")).trim();
  }

  async branchHead(repo: string, branch: string) {
    return (await api(`repos/${repo}/git/ref/heads/${branch}`, "--jq", ".object.sha")).trim();
  }

  async readFile(repo: string, path: string, ref: string) {
    try {
      const base64 = await api(`repos/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`, "--jq", ".content");
      return Buffer.from(base64.replace(/\\n|\s/g, ""), "base64").toString("utf8");
    } catch (error) {
      if (error instanceof GhError && error.message.includes("HTTP 404")) return null;
      throw error;
    }
  }

  async listLabels(repo: string) {
    return lines(await api(`repos/${repo}/labels?per_page=100`, "--paginate", "--jq", ".[].name"));
  }

  async createLabel(repo: string, label: Label) {
    await gh(["label", "create", label.name, "-R", repo, "--color", label.color, "--description", label.description, "--force"]);
  }

  async listSecretNames(repo: string) {
    return lines(await api(`repos/${repo}/actions/secrets`, "--jq", ".secrets[].name"));
  }

  async findOpenPr(repo: string, branchPrefix: string) {
    const rows = lines(await api(`repos/${repo}/pulls?state=open&per_page=100`, "--jq", ".[] | \"\\(.number)\\t\\(.head.ref)\""));
    for (const row of rows) {
      const [number, branch] = row.split("\t");
      if (branch?.startsWith(branchPrefix)) return { number: Number(number), branch };
    }
    return null;
  }

  async commit(repo: string, parent: string, changes: Change[], message: string) {
    const baseTree = (await api(`repos/${repo}/git/commits/${parent}`, "--jq", ".tree.sha")).trim();
    const tree = changes.map((change) =>
      change.content === null
        ? { path: change.path, mode: "100644", type: "blob", sha: null }
        : { path: change.path, mode: "100644", type: "blob", content: change.content },
    );
    const treeSha = JSON.parse(await send("POST", `repos/${repo}/git/trees`, { base_tree: baseTree, tree })).sha;
    return JSON.parse(await send("POST", `repos/${repo}/git/commits`, { message, tree: treeSha, parents: [parent] })).sha;
  }

  async createBranch(repo: string, branch: string, sha: string) {
    await send("POST", `repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha });
  }

  async moveBranch(repo: string, branch: string, sha: string) {
    await send("PATCH", `repos/${repo}/git/refs/heads/${branch}`, { sha, force: false });
  }

  async openPr(repo: string, pr: { branch: string; base: string; title: string; body: string }) {
    const created = await send("POST", `repos/${repo}/pulls`, { title: pr.title, head: pr.branch, base: pr.base, body: pr.body });
    return JSON.parse(created).number;
  }
}
