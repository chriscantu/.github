import { describe, expect, test } from "bun:test";
import { REVIEW_MARKER, planReviewPost } from "../src/review-comment.ts";

const review = "## Standards review\n\nAll 8 checks passed.";

describe("R5 one review comment per PR", () => {
  test("R5: first review on a PR creates a marked comment", () => {
    expect(planReviewPost([], review)).toEqual({ action: "create", body: `${REVIEW_MARKER}\n${review}` });
  });

  test("R5: a later review updates the marked comment in place", () => {
    const comments = [
      { id: 1, body: "Looks good to me" },
      { id: 2, body: `${REVIEW_MARKER}\n## Standards review\nold` },
    ];
    expect(planReviewPost(comments, review)).toEqual({ action: "update", id: 2, body: `${REVIEW_MARKER}\n${review}` });
  });

  test("R5: another workflow's comment without the marker is never overwritten", () => {
    const comments = [{ id: 7, body: "## Standards review\nposted by some other workflow" }];
    expect(planReviewPost(comments, review).action).toBe("create");
  });

  test("R5: an empty review fails instead of posting a blank comment", () => {
    expect(() => planReviewPost([], "  \n")).toThrow(/empty/);
  });
});
