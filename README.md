# .github

This repo is the single source of truth for how my repos work: issue
templates, the PR template, coding standards, and PR review checks. A script
copies these files into each repo by opening a pull request there.

## What gets copied

Everything under `sync/` is copied to the same path in each repo:

- `.github/ISSUE_TEMPLATE/story.md` and `bug.md`: issue templates. Both ask for acceptance criteria.
- `.github/pull_request_template.md`: the PR template.
- `STANDARDS.md`: the coding standards. Each repo's `CLAUDE.md` loads it with an `@STANDARDS.md` line, which the sync adds.
- `.github/workflows/standards.yml`: a short workflow that runs the two PR checks below.

The two PR checks live in `.github/workflows/standards-review.yml`:

- **acceptance-criteria** fails the PR when neither the PR body nor a linked issue lists acceptance criteria. It is plain code, so it always gives the same answer.
- **review** has Claude review the PR against `STANDARDS.md`. A script posts the result as one comment and updates that same comment on every later push. A PR with no findings gets a one-line comment. It never fails the PR.

`config.json` lists the repos, the labels every repo gets, and old files the sync deletes.

## Check for drift

```sh
bun install
bun run drift
```

This prints one row per repo and exits 1 if any repo differs. It also prints
the command to add the review token to any repo that lacks it.

## Sync the repos

1. Edit files under `sync/` or `config.json`, then commit.
2. Run `bun run sync`. To sync one repo only, run `bun run sync --repo <name>`.
3. Review and merge the PR it opens in each repo.

The sync never pushes to a default branch. If a sync PR is already open, it
adds a commit to that PR instead of opening another. It adds missing labels
directly, because labels can't go through a PR, and it never deletes a label.

## Add a repo

1. Add its name to `repos` in `config.json`.
2. Add the review token: `gh secret set CLAUDE_CODE_OAUTH_TOKEN -R chriscantu/<name>`.
3. Run `bun run sync --repo <name>`.

## Fallback defaults

`pull_request_template.md` at this repo's root is GitHub's default for any of
my repos that has no PR template of its own. This repo must stay public for
that default, and for the shared workflow, to reach private repos.

## Tests

```sh
bun test
bun run typecheck
```
