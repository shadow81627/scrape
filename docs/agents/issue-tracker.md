# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments,blockedBy`. The last comment is often the close comment — hunt a resolution in `.comments[].body`, not `[-1].body`. Blocker shape at **Frontier query** below (2026-11-04: guessed `dependencies` as the field first — `--json` rejects unknown names and lists the valid ones; `blockedBy` verified on #162).
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`. Labels **accumulate**: `--add-label` never removes. Stage transitions (factory state machine) must pass both in one call: `gh issue edit <n> --remove-label "<old-stage>" --add-label "<new-stage>"` — two separate calls expose a double-labelled ticket in between.
- **Close**: `gh issue close <number> --comment "..."`
- **Body edits**: read the section back after `gh issue edit <number> --body-file <file>` — an identical body exits 0, so an edit that changed nothing looks like success. (2026-10-27 map Decisions-so-far insert silently no-op'd; probe: read-back showed the inserted line.)

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

When writing issue bodies and comments, reserve `#N` for real ticket references only: benchmark ranks and other `#N` values autolink to unrelated tickets (2026-10-31: ToneBench ranks `#1` to `#14` in #93 linked tickets 1, 2, 8, 10, 14; fixed by `gh issue edit 93`, verified by `gh issue view 93 --json body` reading `ranks 1`).

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above. Take the ticket, its parent, and its blockers; sibling issues cost a fetch each and rarely bear on the ticket in hand.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children, drop any with an open blocker or an assignee; first in map order wins:
  `gh issue list --state open --json number,title,labels,assignees,parent,blockedBy --jq '[.[] | select(.parent.number == <map>) | {number, title, label: [.labels[].name], assignees: [.assignees[].login], blockedBy: .blockedBy.totalCount}]'` — rows with `blockedBy: 0` and `assignees: []` are frontier. Field name is `blockedBy`, shaped `{nodes, totalCount}` (not an array); **`totalCount` counts every dependency edge, including edges to closed blockers** — a row with `totalCount > 0` may still be frontier. Verify each such row against the live gate before calling it blocked: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only). Older gh without `blockedBy` in `--json` falls back to a `Blocked by: #<n>` line in the body.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Research dispatch**: when firing a subagent to resolve a `wayfinder:research` ticket, hand it this contract (agent calls the Skill tool with "research" first): findings as one file `docs/research/<slug>.md` shaped like its siblings; throwaway branch `research/<slug>` off main, commit only that file (the tree may carry a parallel session's work), push, **no PR, never merged**, check the checkout back to `main` before finishing (a parked branch magnetises later sessions' commits onto it); resolve with a comment carrying the one-line gist + branch link, then `gh issue close <n>`; the map's Decisions-so-far is the main session's to edit, never the subagent's. **Interrupted dispatch** (agent killed mid-run) leaves an uncommitted findings file, a local branch and possibly an orphan worktree; the next session finishes it: `git worktree list`, commit the file on the branch, push, gist comment, close, `git worktree remove`. (2026-10-27: release-tooling subagent died post-write pre-push; probe — worktree list clean, #56 closed.)
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
