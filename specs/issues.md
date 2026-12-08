---
summary: Issues contract (ADR 0062). An Issue is a Project's backlog card, coded from the Project's key ledger (GEN-12), with fixed states, priorities, one assignee (a person, a Captain, or a Task), labels, a parent, linked Tasks, comments, subscriptions, and an activity timeline. Covers codes, who is woken, claiming with `--expect-assignee`, what an archived Task hands back, pull request notices, references, and the CLI's write rules.
read_when:
  - adding or changing the Issue record, its states, priorities, assignee, due date, labels, parent, or links
  - changing Issue codes, the Project key ledger, or how numbers are allocated
  - changing who is woken by an Issue change, `issue_assignment`, `issue_event`, or pull request notices
  - changing `--expect-assignee`, `ISSUE_TAKEN`, or `haus task start --issue`
  - changing Issue comments, subscriptions, the activity timeline, sub-issues, or bare `GEN-12` references
  - changing `haus issue` or the `/api/agent/issues` routes, or what happens when a Task archives
---

# Issues

[ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) decides the model.
An Issue is the backlog card: what needs doing, who is on it, and where it stands. A
[Task](tasks.md) is the agent session that does the work. Capy's issue API is the reference for
fields ADR 0062 does not diverge on.

## The record

Wire shapes are `packages/haus-api/src/issue.ts` (record), `issue-timeline.ts` (comments,
activity, detail), `issue-input.ts`, and `issue-agent.ts`. The tRPC feature is
`apps/server/src/haus-api/issue/`. Rules:

- States are fixed and ordered: `backlog`, `todo` (the default), `in_progress` (open), `done`,
  `canceled` (closed). `closedAt` is set exactly while the state is closed.
- Nothing moves an Issue between states except an explicit edit naming the new state: not a merged
  pull request, not a Task starting or archiving, not its last sub-issue closing.
- Priorities are Capy's `urgent`, `high`, `normal` (default), `low`. Queues order by priority, then
  age.
- Every App mutation takes `expectedVersion` and fails closed on conflict. Agent routes may omit it
  and take last-write-wins after bounded retries.
- There is no deletion. Canceled is the end state.
- Issues have no visibility field. Anyone who can read the Project reads its Issues.
- The label catalog is still the `task_labels` table.

## Codes

- A code is the Project's key and a number, `GEN-12`. Numbers come from the key ledger
  (`task_keys`, `allocateIssueNumber` in `apps/server/src/tasks/task-key-ledger.ts`) under the
  entry's row lock after the Server row lock, in the Issue's insert transaction.
- `issues` is unique on `(key_id, number)`.
- A number is never reused; `next_number` only rises.
- An Issue keeps its code for life, and a Project's key is fixed once its first Issue is filed.
- Tasks take no numbers.

## Assignee and wakes

An Issue has at most one assignee. Assigning a Task links it; linking does not assign. Assigning
an open Issue to an archived Task is refused `ISSUE_ASSIGNEE_ARCHIVED`.

The woken agent is derived from the assignee in the write transaction, never stored:

| Assignee | Woken |
| --- | --- |
| an active Task | that Task's agent, never its Captain |
| a Captain | that Captain |
| an archived Task (closed Issues only) | nobody |
| a person | nobody; the person gets unread and push |
| none | nobody |

- The actor never wakes itself, including a Captain whose own Task is the assignee.
- Assigning in `backlog` or on a closed Issue wakes nobody. Moving an assigned Issue out of
  `backlog` to an open state wakes as an assignment.
- Only the derived agent is ever woken. Other linked Tasks are context only. To reach another
  agent, @mention it in a chat it hears.
- A change by a Captain's own crew Task wakes no one; the Captain hears that turn as a crew finish
  ([inbox](inbox.md#crew-finishes)).
- What wakes the derived agent: an assignment to it, a state change, or a comment by someone else,
  and one wake when its last open sub-issue closes. Title, description, priority, label, and due
  edits are activity only.

Inbox items ([inbox](inbox.md#issue-items)) are derived in `apps/server/src/issues/issue-wakes.ts`
and queued in the write transaction; agents dispatch after commit.

- `issue_assignment`, identity `issue-assign:<issueId>:<version>`. Up to 50 per run by priority
  then age. Reassigning, unassigning, or moving to `backlog`, `done`, or `canceled` before a run
  takes it retires it.
- `issue_event` carries a comment, a state change, or a closed last sub-issue. Identity
  `issue-event:<issueId>:<timelineEventId>`. Up to 50 per run. A run carries assignments or events,
  never both.
- An agent's change spends the automation chain; a person's resets it.

People: assigning someone else pushes them after the read grace, and a comment pushes every
subscriber but its author. A push that stopped being news during the grace is dropped. Creators,
assignees, commenters, and anyone who subscribes by hand are subscribers (people only), and get
unread for comments and state changes.

## Claiming

- `haus issue update GEN-12 --assignee … --expect-assignee <none|me|@handle|task:<id>>` writes only
  when the current assignee matches, else fails `ISSUE_TAKEN` naming the holder.
- The verb is `update --expect-assignee`, never `claim`, because a claim is the message lock
  ([claims](claims.md)).
- `haus task start --issue GEN-12` runs in one transaction: the Issue must be open, in the caller's
  home Project, and assigned to the caller or nobody (else `ISSUE_TAKEN`); it creates the Task,
  links and assigns the Issue, and queues the Task's first turn carrying the Issue. It never changes
  the Issue's state and queues no `issue_assignment`. A retry with the same `requestId` returns the
  same Task. Two Captains can never staff the same Issue.

## When a Task archives

Archiving a Task ([tasks](tasks.md#archive)) hands each open Issue assigned to it back to the
Task's Captain, else to the person who started it, in the archive transaction, with an
`assignee_changed` row whose actor is the Server. It wakes and notifies as an assignment by
whoever archived the Task, so a Captain archiving its own Task is not woken by its own Issues. A
closed Issue keeps its archived Task as assignee. Unarchiving takes nothing back. Reopening a closed
Issue whose assignee is an archived Task is refused `ISSUE_ASSIGNEE_ARCHIVED`.

## Sub-issues

`parentId` names another Issue in the same Project (`ISSUE_PARENT_PROJECT`) without cycles
(`ISSUE_PARENT_CYCLE`). A parent's state never moves on its own.

## Links and pull requests

- A Task may link several Issues and an Issue several Tasks. A Task that holds the Issue cannot be
  unlinked; reassign first.
- An Issue shows the pull requests of its linked Tasks. Hand-linked pull requests are not built;
  `haus issue link` takes only `--task`.
- A pull request change reaches agents only through the `pull_request` inbox item
  (`apps/server/src/github/pull-request-wake.ts`), never as an `issue_event`. It goes once per
  identity to the active Task that attached the pull request first.

## Comments and activity

- Comments are markdown with `@handle` mentions and codes resolved at write time. Replies stay one
  level deep: a reply to a reply is stored under the same top-level comment with
  `reply_to_comment_id` naming what it answers. Authors edit their own comments. An `@handle`
  notifies a person and wakes no agent.
- The timeline is append-only `issue_events` with Capy's event kinds plus `due_changed` and
  `labels_changed`. A null actor is the Server.

## References

- A bare code (`GEN-12`) in a message, comment, or description is a passive link: case-sensitive,
  word-bounded, ignored inside code, fences, Markdown links, and URLs. It must match an Issue on
  the Server.
- Messages record `issue_message_links` at write time (the Issue's Mentioned in). A reference wakes
  nobody and posts nothing on the Issue.
- `issue://<issueId>` is the rich link the @ picker inserts.

## Where Issues show

The App surfaces are in [docs/features/issues.md](../docs/features/issues.md). A person's assigned
open Issues show in their lists; there is no attention tier
([ADR 0038](../docs/adr/0038-inbox-is-unread-not-attention.md)).

## CLI and Agent routes

`haus issue` (`--help` is the reference) is served by `apps/server/src/agent-api/issue-routes.ts`.

- Any Captain or Task may create Issues in its own Project and edit any Issue there.
- In another Project it may edit and comment only on Issues assigned to it; any other write there
  is refused `ISSUE_PROJECT_NOT_HOME`.
- Everyone reads every Issue.
- `haus issue list` defaults to open Issues assigned to the caller, by priority then age, at most
  50 rows.
