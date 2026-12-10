# Shared Repo Standards

**Ask (fixed):** Code and config: one source of truth that gives every active repo the same issue templates, the same coding standards for humans and Claude, and the same review checks on pull requests.

**Problem + evidence:** I set the same standards up by hand in each repo, and they drift. On 2026-12-07 the GitHub API showed:
- The bug templates in `leadership-toolkit`, `claude-eisenhower` and `speedreader-chrome` all differ (different file hashes). `claude-eisenhower` still uses GitHub's stock template.
- Six repos have a `CLAUDE.md` (21 to 174 lines) with overlapping sections worded differently.
- Only 2 of 7 repos run an AI review, and the two prompts differ.
- This repo (`chriscantu/.github`) already serves a default PR template, but GitHub ignores defaults for any repo that has its own `.github/ISSUE_TEMPLATE/` folder. Four repos do.

**Early checks run:**
- GraphQL `pullRequestTemplates` / `issueTemplates` per repo → the default PR template reaches `job-seeker` (private), `speed-reader` and `claude-eisenhower`, so a public `.github` repo can serve private repos.
- `gh api user --jq .plan.name` plus a branch-protection read on `job-seeker` → HTTP 403 "Upgrade to GitHub Pro". Required checks are impossible on the 2 private repos on the free plan.
- `gh secret list` → only `leadership-toolkit` and `claude-safari-extension` have `CLAUDE_CODE_OAUTH_TOKEN`. The other 5 can't run a Claude review yet.

## Decisions

- **Repos in scope** (kept in `config.json`, which also holds the labels and the removal list): `job-seeker`, `leadership-toolkit`, `eisenhower-mac`, `speed-reader`, `claude-eisenhower`, `claude-safari-extension`, `speedreader-chrome`.
- **Source of truth:** this repo. Files to copy live under `sync/`, laid out at the same paths they get in the target repos.
- **Delivery:** copy the files instead of relying on GitHub's defaults. A local script opens one PR per repo and never pushes to a default branch. Labels are the one exception (R10), because labels aren't files.
- **Review:** report-only, except the acceptance-criteria check (R6), which fails the PR. Nothing is a *required* check, because extra C was declined.
- **Tooling:** TypeScript on Bun, tested with `bun test`.

## Requirements

| ID | Requirement (WHEN <trigger> THE SYSTEM SHALL <behavior>) | Check (runnable, solo) |
|----|----|----|
| R1 | WHEN someone opens a new issue in an in-scope repo, THE SYSTEM SHALL offer `story.md` (**AS A / I WANT TO / SO THAT** plus `## Acceptance criteria`) and `bug.md` (**EXPECTED RESULT / ACTUAL RESULT / STEPS TO REPRODUCE** plus `## Acceptance criteria`). Both are byte-identical to the copies in `sync/.github/ISSUE_TEMPLATE/`. | `gh api graphql` `issueTemplates` for each repo lists both names, AND `bun run drift` shows `match` for both files |
| R2 | WHEN someone opens a PR in an in-scope repo, THE SYSTEM SHALL fill the body from a `pull_request_template.md` byte-identical to `sync/.github/pull_request_template.md`, which keeps the current template's `ACCEPTANCE CRITERIA` and `Test Plan` sections. | `bun run drift` shows `match`; `bun test -t "R2"` confirms the template contains both headings |
| R3 | THE SYSTEM SHALL keep a `STANDARDS.md` at each repo root, byte-identical to `sync/STANDARDS.md`. It states the rules behind every review check: acceptance criteria; determinism (i) production logic gets time, randomness, network and global state passed in, and (ii) tests never use real clocks, sleeps, network or test order; self-documenting code; DRY; following the existing architecture; SOLID; no silent failures (no swallowed errors, unhandled rejections, or unhandled external-call errors); test coverage (new logic and bug fixes ship with tests). Checks 7 and 8 were added on 2026-12-08, adapted from claude-safari-extension's own review jobs. The first draft is seeded from the Coding Principles and clarity rules in my global `~/.claude/CLAUDE.md`, and I approve the wording in the PR that adds it. | `bun run drift` shows `match`; `bun test -t "R3"` asserts all eight rule headings exist in order in `sync/STANDARDS.md` |
| R4 | WHEN Claude Code opens any in-scope repo, THE SYSTEM SHALL load `STANDARDS.md` through an `@STANDARDS.md` line in that repo's `CLAUDE.md`. Sync creates a one-line `CLAUDE.md` if the repo has none, and otherwise adds the line without changing other content. | `bun run drift` column `claude-import` = `ok`; `bun test -t "R4"` covers the add-without-clobbering and create-if-missing cases |
| R5 | WHEN a non-Dependabot PR opens, gets new commits, has its body edited, or is marked ready, THE SYSTEM SHALL keep one review comment on the PR, updated in place on each run, with eight sections: acceptance criteria (each criterion marked Met / Not met / Can't tell), deterministic, self-documenting, DRY, existing architecture, SOLID, no silent failures, test coverage. Each finding cites `file:line`. When every criterion is Met and no check has findings, the comment is one line instead. The job passes whatever it finds (report-only). It runs from a reusable workflow `.github/workflows/standards-review.yml` in this repo. | In a sandbox repo, open a seeded draft PR with one known violation per check (duplicated function, `Date.now()` in logic, a vague name, a `sleep` in a test, a SOLID break, an off-pattern file, a swallowed error, untested new logic) and a clean control PR. Re-run the review 3 times on each (`gh run rerun <id> -R <sandbox>`) and read each comment with `gh pr view <n> -R <sandbox> --comments`. Pass when all eight sections appear in every run, each seeded violation is named in at least 2 of 3 runs, and the clean PR gets no findings in at least 2 of 3 runs |
| R6 | WHEN a PR by anyone other than `dependabot[bot]` opens or its body is edited, THE SYSTEM SHALL fail the `acceptance-criteria` check unless the PR body or a linked issue has an "Acceptance criteria" heading or label line (any case; a line holding only the label, plain, bold, or with a colon, counts) followed by at least one non-empty bullet. A linked issue is one referenced as `Closes`/`Fixes`/`Resolves`/`Re` `#N` or `owner/repo#N`. The check is plain code with no LLM, so the same input always gives the same result. | `bun test -t "R6"` with fixtures: an empty template bullet `- ` fails, a filled PR body passes, a plain or bold `ACCEPTANCE CRITERIA` label line passes, criteria only in a linked issue passes, a cross-repo link passes, a Dependabot author passes. Live: in the sandbox repo, a PR with an empty AC section shows a red `acceptance-criteria` check in `gh pr checks <n>` |
| R7 | THE SYSTEM SHALL give each in-scope repo a stub `.github/workflows/standards.yml` that calls R5 and R6 at `chriscantu/.github@main` and passes in the repo's `CLAUDE_CODE_OAUTH_TOKEN`. | `bun run drift` shows `match` for the stub |
| R8 | WHEN I run `bun run sync [--repo <name>]`, THE SYSTEM SHALL open one PR per out-of-date repo on branch `standards/sync-<short-sha>`, holding only the changed `sync/` files plus the R4 edit. It never pushes to a default branch, opens nothing for an in-sync repo, and updates an open sync PR instead of opening a second one. Each sync PR body fills in its own acceptance criteria, so it passes R6. | `bun test -t "R8"` with `gh` stubbed: no default-branch push, no PR when in sync, an existing PR gets updated. Live: run `bun run sync` twice; after the second run, `gh pr list -R chriscantu/<repo> --search "head:standards/sync"` shows at most one open PR per repo |
| R9 | WHEN I run `bun run drift`, THE SYSTEM SHALL print a table with one row per repo and one column per synced file, plus columns for `claude-import`, `token-secret` and `labels`. Each cell says `match`, `differs` or `missing`. The command exits 1 if any cell isn't `match`/`ok`. | `bun test -t "R9"` with stubbed repo states. Live: exit 1 today (before the first sync) and exit 0 after the sync PRs merge and the secrets are set |
| R10 | WHEN `bun run sync` runs, THE SYSTEM SHALL create every label in `config.json` that a repo is missing (the labels the templates apply, including `bug` and `story`). It writes directly with `gh label create`, because labels can't go through a PR. It only adds labels and never deletes one. | `bun test -t "R10"` asserts no delete calls; `bun run drift` column `labels` = `ok` |
| R11 | WHEN a repo lacks the `CLAUDE_CODE_OAUTH_TOKEN` secret, THE SYSTEM SHALL report `missing` in the drift `token-secret` column and print the `gh secret set` command to fix it. The script never reads or writes secret values. | `bun run drift` today shows `missing` for the 5 repos found on 2026-12-07; `bun test -t "R11"` confirms no secret-value API call |
| R12 | WHEN a sync PR is opened, THE SYSTEM SHALL also delete each file listed under `remove` in `config.json` that exists in that repo. The list starts with the old templates (`bug_report.md`, `feature_request.md`, `task.md`, `PULL_REQUEST_TEMPLATE.md`) and the old review workflows (`claude-review.yml`, `claude-code-review.yml`). It must never list a path that sync also writes, such as `story.md`. Deletions go only through the PR, so I approve each one. | `bun test -t "R12"` asserts listed files land in the PR as deletions, nothing outside the list is deleted, and the removal list shares no path with `sync/`; `bun run drift` adds a `stale-files` column that shows `ok` after merge |
| R13 | THE SYSTEM SHALL describe the sync flow in this repo's `README.md` (`bun run sync`, `bun run drift`, how to add a repo) and drop the claim that its files serve "every repo on this account". The change ships in the same PR as the sync script. | `grep -c "bun run sync" README.md` ≥ 1, `grep -c "bun run drift" README.md` ≥ 1, and `grep -c "every repo on this account" README.md` = 0 |

## Out of scope

- **Required checks or branch protection (extra C):** the free plan blocks it on the 2 private repos, LLM review results vary between runs, and Dependabot PRs can't read secrets.
- **Pinning repos to tagged versions (extra D):** every stub calls `@main`.
- **A shared Dependabot config (extra E).**
- **Lint configs and build/test CI:** they stay per repo, since the stacks differ (Swift, TypeScript, JavaScript).
- **Repos not listed in `config.json`.**
- **Pushing directly to main, or a scheduled sync Action** (#4 options B and C).
- **Failing a PR because the AI reviewer judged a criterion "Not met":** that verdict is report-only.

## Accepted extras (from step 2)

- **A. Drift report:** R9, plus the drift columns in R4, R7, R10 and R11.
- **B. Shared labels:** R10.

## Open questions

None. All questions were resolved on 2026-12-07.
