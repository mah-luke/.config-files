---
name: catch-up
description: Use when the user says "catch up" or "catch me up" on an existing work session. Check whether the work is still needed, then either resolve the session in Herdr or bring the branch up to date and give a short recap.
license: MIT
compatibility: Requires Git, an authenticated GitHub CLI (gh), and Herdr with hc and the dotfiles Agents sidebar to archive a session as Resolved.
---

# Catch Up

A catch-up request authorizes the actions below without another approval. It
does not authorize merging any PR, closing anyone else's PR, or touching
shared resources or uncommitted user edits.

## 1. Check if the work is still needed

Identify the repository, branch, and this session's PRs and issues from the
thread and GitHub. Fetch the latest `origin` and verify against live GitHub
and the current default branch:

- Was our PR already merged or closed?
- Is the problem fixed, removed, or obsolete on the default branch?
- Has a core teammate already shipped a fix or opened a further-along PR?
- Does the work still warrant the user's attention?

Choose **DROP** only when the evidence is clear. Choose **CONTINUE** if the
work is still needed or the call is borderline. Report unavailable evidence;
never treat a failed lookup as proof that a PR or problem no longer exists.

## 2A. DROP — close, notify, clean up, archive

Before changing anything, verify the Herdr terminal address as described in
step 4 so a missing or ambiguous target blocks DROP rather than leaving it
partially done.

1. **Close.** Automatically close this session's own open PRs and any now-
   obsolete issues this session opened. Give a one-line reason for each. Leave
   shared issues open, especially if a teammate's open PR will resolve them.
   Do not infer ownership just because an item was mentioned or linked.
2. **Notify.** If closing our PR in favor of a teammate's open PR, comment on
   theirs directly with `gh pr comment`. For example: “I closed [our PR](URL)
   in favor of this one. If this won't merge, please let USER know directly.”
   Use the actual closed PR link and identify the user without guessing a handle.
3. **Clean up.** Stop or remove only session-started resources, using exact
   recorded handles (task or terminal ID, PID after checking its command line,
   exact temporary database or branch name). Never target by port, process name,
   or pattern. Leave shared resources, unidentifiable resources, and user-owned
   dirty worktree files untouched; report anything intentionally skipped.
4. **Archive.** After all required actions succeed, mark only this session as
   **Resolved** in the dotfiles Herdr Agents sidebar. Require a nonempty
   `HC_TERMINAL_ID`. Use `hc get "$HC_TERMINAL_ID" --json` to verify that it is
   this session's exact terminal address. Never fall back to focus, tab title,
   pane ID, or a guessed address. Run
   `hc label "$HC_TERMINAL_ID" dotfiles.resolved=1`, then confirm with `hc get`
   that `labels["dotfiles.resolved"]` is `"1"`. This is the sidebar's Resolved
   action; do not kill the terminal or close its tab or workspace to archive it.

Give a short receipt of what was closed, posted, cleaned up, skipped, and
whether the session was resolved. If a required action fails, report the
blocker and any changes already made. Do not mark the session resolved after a
failed DROP action. Intentional skips are not failures.

## 2B. CONTINUE — modernize and recap

1. **Modernize automatically.** Check changes on the freshly fetched base
   since divergence for conceptual conflicts (changed APIs or invariants,
   moved or deleted paths). A clean rebase is not enough. If the goal still
   holds but the implementation no longer fits, stop before pushing and
   recommend the smallest credible rewrite.

   For an existing PR, verify its base, head repository and full branch ref.
   Record the exact remote head SHA before rebasing; stop if the local work
   does not match the intended PR history or if the target is unclear. Rebase
   onto the fetched PR base. If the active worktree has uncommitted edits, use
   a disposable worktree detached at the verified PR head, leaving the active
   checkout and its branch untouched. Use `git range-diff` to check that the
   rebase preserves the intended changes and run focused checks on the touched
   area. Only after successful verification, push the rebased head to the
   verified PR head ref with an explicit lease
   (`--force-with-lease=<head-ref>:<pre-rebase-remote-sha>`). If the lease fails,
   report it instead of overriding it or retrying with a fresh lease. If a
   disposable checkout was used, report that the local branch was left alone.

   If GitHub confirms there is no PR, rebase a clean local branch onto its
   latest base and leave dirty edits untouched. Do not force-push a branch
   without a PR. If any required check or rebase step fails, report the
   blocker in the recap and do not push.

2. **Recap.** Leave the Herdr session unresolved. In plain English, give a
   recap the user can scan in 15 seconds, without commit logs or diff narration:
   - **What this is:** One sentence on the problem and why it still matters.
   - **Where it's at:** PR or issue link, what's built, rebase or rework status,
     and live CI and review state. Say when a status could not be verified.
   - **What's left:** One to three bullets on blockers or remaining work.
   - **Next step:** One concrete action or decision, recommendation first.
