// GitHub Actions entry point that posts review.md as the PR's single standards
// review comment, creating it on the first run and editing it afterwards.
import { planReviewPost, type PrComment } from "./review-comment.ts";

const REVIEW_FILE = "review.md";
const PAGE_SIZE = 100;

const token = process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY;
const prNumber = process.env.PR_NUMBER;
if (!token || !repo || !prNumber) throw new Error("GITHUB_TOKEN, GITHUB_REPOSITORY, and PR_NUMBER must be set.");

async function github(path: string, init: RequestInit = {}): Promise<unknown> {
  const response = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`GitHub ${init.method ?? "GET"} ${path} failed: ${response.status} ${await response.text()}`);
  return response.json();
}

async function listComments(): Promise<PrComment[]> {
  const comments: PrComment[] = [];
  for (let page = 1; ; page++) {
    const batch = (await github(`/repos/${repo}/issues/${prNumber}/comments?per_page=${PAGE_SIZE}&page=${page}`)) as PrComment[];
    comments.push(...batch);
    if (batch.length < PAGE_SIZE) return comments;
  }
}

const reviewFile = Bun.file(REVIEW_FILE);
if (!(await reviewFile.exists())) throw new Error(`${REVIEW_FILE} was not written; the review step produced no output.`);

const post = planReviewPost(await listComments(), await reviewFile.text());
if (post.action === "update") {
  await github(`/repos/${repo}/issues/comments/${post.id}`, { method: "PATCH", body: JSON.stringify({ body: post.body }) });
  console.log(`Updated standards review comment ${post.id}.`);
} else {
  await github(`/repos/${repo}/issues/${prNumber}/comments`, { method: "POST", body: JSON.stringify({ body: post.body }) });
  console.log("Created standards review comment.");
}
