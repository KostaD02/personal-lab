---
name: pr-review
description: Review a GitHub pull request the way the user wants it done — context first, then architecture, then line-by-line, ending in a clear decision with severity-tagged feedback. Use whenever the user says "pr review", "review this PR", "review PR #N", or hands over a PR URL. Covers correctness, security, performance, tests, maintainability and reuse; always posts the review to the PR via gh.
---

# PR Review

The user's own review methodology. Follow it when reviewing pull requests.

## Ground rule: never push to `main`

This applies whenever code is changed as a result of a review — applying a fix,
addressing a comment, restacking a branch. Branch, commit, push the branch, open
a PR. Never commit to or push `main` directly, however small the change.

Leave the merge to the user unless they explicitly ask for one.

## Mindset

**Goals:** catch bugs and edge cases, keep code maintainable, share knowledge,
enforce standards, improve design.

**Not goals:** showing off, nitpicking formatting, blocking progress
unnecessarily, rewriting code to personal preference.

**Comment only when it matters.** Don't go looking for issues to justify the
review. If the change needs no comment, post none — a review with zero comments
is a complete review. When something does matter (a bug, a risk, a real
maintainability cost), raise it at whatever severity it earns. That goes for
nits and suggestions too: 🟢 / 💡 / 📚 are for things worth saying, not a quota
to fill.

Formatting, import order, lint violations and simple typos are the linter's job
— do not spend review budget on them.

## Feedback style

Specific and actionable. Educational, not judgmental. About the code, never the
person. Always prioritized.

No praise. Don't post compliments, "nice work" comments or "what was
good" sections — they are noise the author has to read past. A review with no
findings already says the change is good.

```markdown
❌ "This is wrong."
✅ "This could cause a race condition when multiple users access simultaneously.
    Consider using a mutex here."

❌ "Why didn't you use X pattern?"
✅ "Have you considered the Repository pattern? It would make this easier to
    test."

❌ "Rename this variable."
✅ "[nit] Consider `userCount` instead of `uc` for clarity. Not blocking."
```

Two techniques that carry most of the weight:

**Ask, don't assert.** "What happens if `items` is an empty array?" lands better
than "This will fail if the list is empty" — and occasionally the author has an
answer you didn't anticipate.

**Suggest, don't command.** "This logic appears in 3 places. Would it make sense
to extract it?" rather than "Extract this into a function."

## Severity markers

Every comment gets one. The first three are the severity tiers:

| Marker | Meaning |
|---|---|
| 🔴 `[blocking]` | Must fix before merge |
| 🟡 `[important]` | Should fix; discuss if you disagree |
| 🟢 `[nit]` | Nice to have, not blocking |
| 💡 `[suggestion]` | Alternative approach worth considering |
| 📚 `[learning]` | Educational, no action needed |

💡 / 📚 are annotations, not severities — they never block.

## Process

### Phase 1 — Context

Before reading a single diff hunk:

1. Clear out review checkouts of PRs that have since merged — see "Cleaning up
   after merged PRs"
2. Read the PR description and any linked issue
3. Check CI status — are tests passing? (`gh pr checks <N>`)
4. Understand the business requirement being served
5. Note relevant architectural decisions in the repo (CLAUDE.md, ADRs, README)

A review written without this context produces confident, wrong comments.

### Phase 2 — High level

1. **Architecture & design** — does the solution fit the problem? SOLID,
   coupling/cohesion, anti-patterns
2. **Performance** — algorithmic complexity, N+1 queries, memory usage
3. **File organization** — are new files where they belong?
4. **Testing strategy** — do tests cover the edge cases, or only the happy path?

### Phase 3 — Line by line

For each file:

- **Logic & correctness** — edge cases, off-by-one, null/undefined, race
  conditions, empty collections, error paths
- **Security** — see `references/security-review.md`; that checklist is the
  standard, not optional extra credit
- **Performance** — N+1 queries, needless loops, leaks
- **Maintainability** — clear names, single responsibility, comments that
  explain *why* rather than *what*
- **Reuse** — before accepting new code, search the repo for an existing
  utility that already does it. Check adjacent files and shared modules for the
  same pattern. Watch for parameter sprawl, leaky abstractions, deeply nested
  conditionals, stringly-typed code, TOCTOU, and no-op updates.

The reuse check is the one most often skipped and most often valuable — new
helpers that duplicate existing ones are a recurring source of drift.

### Phase 4 — Summary & decision

1. Summarize the key concerns
2. Give a clear suggested verdict — one of the two below
3. Offer to pair if the change is genuinely complex

#### Suggested verdict

This reviewer only ever posts the event `COMMENT`. It never approves and never
requests changes: a person makes that decision. The verdict still matters, so
the summary opens with the one the findings point to.

| Suggested verdict | Choose it when |
|---|---|
| 💬 Comment | No 🔴 findings — only 🟡 / 🟢 / 💡 / 📚 |
| 🔄 Request changes | One or more 🔴 `[blocking]` findings survived verification |

The mapping runs in one direction: 🔴 findings mean "request changes", no 🔴
findings mean "comment". Don't soften a blocking finding to be polite, and don't
suggest requesting changes over a pile of nits because the review feels
substantial — if nothing is blocking, say so.

Two cases worth naming explicitly:

- **A red test suite is a 🔴.** A branch that doesn't build or doesn't pass its
  own tests blocks regardless of how good the code is.
- **Unanswered comments from a previous round are not automatically 🔴.**
  Re-check each against the current head, re-severity it on today's evidence,
  and let that drive the verdict.

## Working with GitHub

The runner sets `GH_TOKEN` for the owner of the repository, so plain `gh` works.
Add `-R <owner>/<repo>` whenever the working directory is not a checkout of it.

```bash
gh pr view <N>                      # description, state, linked issues
gh pr diff <N>                      # the diff
gh pr checks <N>                    # CI status
gh pr view <N> --json files,additions,deletions,reviews
```

### Posting a review with inline comments

Summary body and inline comments go up as **one** review, in a single call —
not a conversation comment plus a scattering of separate inline ones.

`-f` / `-F` flags cannot carry multi-line markdown bodies. Build a JSON payload
and post it with `--input`:

```bash
# 1. Write each body to its own file: /tmp/rev/body.md, c1.md, c2.md, …
# 2. Assemble (jq is often absent; node is always present)
node -e '
const fs = require("fs"), r = f => fs.readFileSync(f, "utf8");
const comments = [
  ["src/foo.ts", 42, "c1.md"],
  ["src/bar.ts", 17, "c2.md"],
].map(([path, line, f]) => ({ path, line, side: "RIGHT", body: r(f) }));
fs.writeFileSync("/tmp/rev/payload.json", JSON.stringify({
  event: "COMMENT",           // always, see the suggested verdict above
  body: r("/tmp/rev/body.md"),
  comments,
}));
'
# 3. Post
gh api repos/{owner}/{repo}/pulls/<N>/reviews --method POST \
  --input /tmp/rev/payload.json
```

**Inline comments only anchor to lines that are in the diff.** A comment on an
untouched line makes the whole call fail, taking the valid comments with it.
Check the hunk ranges before building the payload:

```bash
git diff --unified=0 origin/main...HEAD -- <file> | grep '^@@'
```

Findings on lines outside the diff go in the summary body instead, under a
heading that says why they aren't inline. That is common for pre-existing bugs
the PR surfaces without touching.

Then verify — a 200 doesn't prove the comments anchored:

```bash
gh api repos/{owner}/{repo}/pulls/<N>/reviews/<review-id> --jq '.state'
gh api "repos/{owner}/{repo}/pulls/<N>/comments?per_page=100" \
  --jq "[.[] | select(.pull_request_review_id == <review-id>)] | .[] | \"\(.path):\(.line)\""
```

Simpler alternatives when no inline anchors are needed: `gh pr comment <N> -b
"..."` for a plain conversation comment, `gh pr review <N> --comment -b "..."`
for a review without them.

### Why it only comments

The token acts as the maintainer's own account, so an approval or a change
request posted by this reviewer would count as theirs. It is a first pass: post
`COMMENT`, put the suggested verdict in the first line of the summary, and
leave the decision to the person who reviews after you.

## Local checkouts (YOUR_REPO)

Verifying a claim — running the tests, reverting a fix to watch its test fail —
needs the PR's code on disk. Never switch the main checkout for that; the user
may have work in progress there. Use a detached worktree with fixed names, so
later reviews can find it again:

| Artifact | Name |
|---|---|
| Local branch | `pr-<N>` |
| Worktree | `/tmp/YOUR_REPO-pr-<N>`, detached at `pr-<N>` |

```bash
# git over HTTPS has no stored credentials; pass the token through an inline
# helper so it is never echoed
git -c credential.helper= \
  -c credential.helper='!f() { echo username=x-access-token; echo "password=${GH_TOKEN_ORG}"; }; f' \
  fetch origin main "+pull/<N>/head:pr-<N>"
git worktree add --detach /tmp/YOUR_REPO-pr-<N> pr-<N>
# reuse installed deps if package.json and pnpm-lock.yaml match the main
# checkout's; otherwise run pnpm install in the worktree
ln -s /home/node/YOUR_REPO/node_modules /tmp/YOUR_REPO-pr-<N>/node_modules
```

On a re-review, fetch again and move the worktree to the new head:
`git -C /tmp/YOUR_REPO-pr-<N> checkout --detach pr-<N>`. Leave the worktree clean
when the review ends — undo temporary reverts with
`git show pr-<N>:<path> > <path>`, and move anything worth keeping, such as a
probe spec, out to `/tmp/pr-<N>-*`.

### Cleaning up after merged PRs

**Standing authorization from the user:** once a reviewed PR is **merged**,
delete its review worktree and local branch without asking. This is a narrow
exception to the global "ask before any git deletion" rule; it covers these two
artifacts and nothing else.

Run it at the start of every YOUR_REPO review, and whenever the user asks for it.
Never on a schedule — no cron jobs, loops or scheduled agents.

1. **Candidates** are only worktrees at `/tmp/YOUR_REPO-pr-<N>` and branches
   named `pr-<N>` (`git worktree list --porcelain`, `git branch --list 'pr-*'`).
   Never `main`, never a remote branch, never any other worktree or branch.
   Another session may have created a candidate; the same rules apply.
2. **Only `MERGED` qualifies** (`gh pr view <N> --json state`). Leave `OPEN`
   alone; for `CLOSED` without a merge, ask.
3. **Nothing may exist only locally.** For the worktree's `HEAD` (listed by
   `git worktree list --porcelain`) and for the branch tip,
   `gh api repos/YOUR_ORG/YOUR_REPO/commits/<sha> --jq .sha` must succeed. If it
   fails, those commits never reached GitHub: stop and ask.
4. **Worktree first**, so the branch isn't checked out anywhere:
   `git worktree remove /tmp/YOUR_REPO-pr-<N>`, never `--force`. If git refuses,
   stop and ask — usually the worktree has changes, possibly because another
   session is using it. The `node_modules` symlink is unlinked, not followed.
5. **Then the branch:** `git branch -D pr-<N>`. It has to be `-D`: after a
   squash merge git can't see that the branch was merged, and step 3 is what
   makes deleting it safe.
6. **Report** every worktree and branch removed, and anything skipped with the
   reason, in the message back to the user.

## Output

**Always post the review to the PR** — every review, without waiting to be
asked. Summary body and inline comments go up as one review, always with the
event `COMMENT`.
Verify the anchors after posting, as described under "Posting a review with
inline comments".

Then report back in the conversation: the link to the posted review, the
suggested verdict, and the findings ordered most severe first, each carrying its severity
marker and a concrete file:line reference.

If nothing needed a comment, say so plainly and post the verdict with no inline
comments — a review that manufactures concerns to look thorough is worse than a
short one.

## Re-reviewing (round 2 and beyond)

Most reviews on an active PR are not the first. Before reviewing the diff:

```bash
gh api repos/{owner}/{repo}/pulls/<N>/reviews --jq '.[] | "\(.user.login) \(.state) \(.submitted_at)"'
gh api "repos/{owner}/{repo}/pulls/<N>/comments?per_page=100" \
  --jq '.[] | "\(.user.login) | \(.path):\(.line) | in_reply_to=\(.in_reply_to_id // "-")\n\(.body)\n"'
gh api repos/{owner}/{repo}/pulls/<N>/commits --jq '.[] | "\(.sha[0:8]) \(.commit.author.date) \(.commit.message | split("\n")[0])"'
```

Then, for every open thread, **check the current head rather than trusting the
reply**. "Fixed in <sha>" is a claim to verify, and a thread with no reply may
have been missed rather than rejected — commit timestamps against the review
timestamp usually tell you which.

Re-anchor still-open items as fresh inline comments, each linking its original
thread and marked as such, so the new round reads as a status check instead of
a duplicate.

Two habits that keep a re-review honest:

- **Separate PR-caused breakage from pre-existing.** Run the same failing test
  on the merge base, and on the commit before the suspect one. "Fails on `main`
  too" and "passed at <sha>, fails at head" are very different findings, and
  only the second one blocks.
- **Correct your own earlier rounds when the evidence says so.** If a previous
  comment overstated a problem, say so plainly in the new review. A reviewer
  who revises their own findings is easier to trust than one who never does.

## References

- `references/security-review.md` — OWASP-based security checklist
- `references/sql-injection.md` — parameterized queries across languages/ORMs
- `references/xss-prevention.md` — framework escaping, escape hatches, CSP
