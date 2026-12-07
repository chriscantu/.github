import type { Change, GitHub, Label, OpenPr } from "../src/github.ts";

type Repo = {
  defaultBranch: string;
  branches: Map<string, string>;
  labels: string[];
  secrets: string[];
  prs: { number: number; branch: string; base: string; title: string; body: string }[];
};

// In-memory stand-in for GitHub. Each commit stores a full snapshot of files.
export class FakeGitHub implements GitHub {
  readonly calls: string[] = [];
  private repos = new Map<string, Repo>();
  private commits = new Map<string, Map<string, string>>();
  private nextSha = 1;

  addRepo(name: string, files: Record<string, string>, extra: { labels?: string[]; secrets?: string[] } = {}): void {
    const sha = this.store(new Map(Object.entries(files)));
    this.repos.set(name, {
      defaultBranch: "main",
      branches: new Map([["main", sha]]),
      labels: extra.labels ?? [],
      secrets: extra.secrets ?? [],
      prs: [],
    });
  }

  repo(name: string): Repo {
    const repo = this.repos.get(name);
    if (!repo) throw new Error(`no repo ${name}`);
    return repo;
  }

  filesAt(name: string, branch: string): Map<string, string> {
    const sha = this.repo(name).branches.get(branch);
    if (!sha) throw new Error(`no branch ${branch}`);
    return this.commits.get(sha)!;
  }

  async defaultBranch(repo: string) {
    return this.repo(repo).defaultBranch;
  }

  async branchHead(repo: string, branch: string) {
    return this.repo(repo).branches.get(branch)!;
  }

  async readFile(repo: string, path: string, ref: string) {
    return this.filesAt(repo, ref).get(path) ?? null;
  }

  async listLabels(repo: string) {
    return [...this.repo(repo).labels];
  }

  async createLabel(repo: string, label: Label) {
    this.calls.push(`createLabel ${repo} ${label.name}`);
    this.repo(repo).labels.push(label.name);
  }

  async listSecretNames(repo: string) {
    this.calls.push(`listSecretNames ${repo}`);
    return [...this.repo(repo).secrets];
  }

  async findOpenPr(repo: string, branchPrefix: string): Promise<OpenPr | null> {
    const pr = this.repo(repo).prs.find((p) => p.branch.startsWith(branchPrefix));
    return pr ? { number: pr.number, branch: pr.branch } : null;
  }

  async commit(repo: string, parent: string, changes: Change[], message: string) {
    this.calls.push(`commit ${repo} ${message}`);
    const files = new Map(this.commits.get(parent)!);
    for (const change of changes) {
      if (change.content === null) files.delete(change.path);
      else files.set(change.path, change.content);
    }
    return this.store(files);
  }

  async createBranch(repo: string, branch: string, sha: string) {
    this.calls.push(`createBranch ${repo} ${branch}`);
    this.repo(repo).branches.set(branch, sha);
  }

  async moveBranch(repo: string, branch: string, sha: string) {
    this.calls.push(`moveBranch ${repo} ${branch}`);
    this.repo(repo).branches.set(branch, sha);
  }

  async openPr(repo: string, pr: { branch: string; base: string; title: string; body: string }) {
    this.calls.push(`openPr ${repo} ${pr.branch}`);
    const number = this.repo(repo).prs.length + 1;
    this.repo(repo).prs.push({ number, ...pr });
    return number;
  }

  private store(files: Map<string, string>): string {
    const sha = `sha${this.nextSha++}`;
    this.commits.set(sha, files);
    return sha;
  }
}
