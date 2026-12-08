// Keeps one standards review comment per PR (SPEC R5). The hidden marker is
// how a later run finds its own comment without touching other workflows' comments.
export const REVIEW_MARKER = "<!-- standards-review -->";

export type PrComment = { id: number; body: string | null };

export type ReviewPost = { action: "create"; body: string } | { action: "update"; id: number; body: string };

export function planReviewPost(comments: PrComment[], review: string): ReviewPost {
  if (review.trim() === "") throw new Error("review.md is empty; the review step produced no output.");
  const body = `${REVIEW_MARKER}\n${review.trim()}`;
  const existing = comments.find((comment) => comment.body?.startsWith(REVIEW_MARKER));
  return existing ? { action: "update", id: existing.id, body } : { action: "create", body };
}
