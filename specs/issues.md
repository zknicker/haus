---
summary: The Issues contract (ADR 0062). An Issue is the backlog card of one Project, coded with that Project's key (GEN-12) from the Project's key ledger, with fixed states (Backlog, Todo, In progress, Done, Canceled), Capy's priorities, one assignee (a person, a Captain or a Task), a due date, labels, a parent, linked Tasks and pull requests, comments, subscriptions of people and Agents, and an activity timeline. The woken agent is derived from the assignee, claiming is compare-and-swap with `--expect-assignee`, and starting assigned work sets In progress. Covers the record, codes, wakes, `issue_assignment` and `issue_event`, pull request notices, references, the CLI and Agent routes, and what an archived Task hands back.
read_when:
  - adding or changing the Issue record, its states, priorities, assignee, due date, labels, parent, or links
  - changing Issue codes, the Project key ledger, or how numbers are allocated
  - changing who is woken by an Issue change, `issue_assignment`, `issue_event`, pull request notices, or Captain queues
  - changing `--expect-assignee`, `ISSUE_TAKEN`, or `haus task start --issue`
  - changing Issue comments, subscriptions, the activity timeline, sub-issues, or bare `GEN-12` references
  - changing `haus issue` or the `/api/agent/issues` routes
  - changing what happens to an Issue when its Task archives
---

# Issues

[ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) decides the model.
An **Issue** is the backlog card: what needs doing, who is on it, and where it stands. A
[Task](tasks.md) is the agent session that does the work; an Issue links the Tasks working on it.
Capy's issue API is the reference for every field below that ADR 0062's divergence table does not
name. This spec is the target contract; everything here is new in step 2 unless it names another
step or cites current code. Steps 2 to 6 release together (ADR 0062, Build order).

## The record

```ts
type IssueState = 'backlog' | 'todo' | 'in_progress' | 'done' | 'canceled';
type IssueStateType = 'open' | 'closed'; // backlog, todo, in_progress are open
type IssuePriority = 'urgent' | 'high' | 'normal' | 'low';

type IssueActor =
    | { kind: 'user'; userId: string }
    | { kind: 'captain'; agentId: string }
    | { kind: 'task'; taskId: string };

type IssueAssignee = IssueActor;

type Issue = {
    id: string; // `iss_`
    code: string; // `<key>-<number>`, e.g. GEN-12
    number: number;
    projectId: string; // the Project's channel Chat id
    title: string; // 1–500
    description: string; // markdown, ≤ 20,000
    state: { id: IssueState; type: IssueStateType };
    priority: IssuePriority; // default 'normal'
    assignee: IssueAssignee | null;
    dueOn: string | null; // a date, display only
    labelIds: string[]; // ≤ 20, from the Server's label catalog
    parentId: string | null;
    subIssueCount: number;
    closedSubIssueCount: number;
    creator: IssueActor;
    taskIds: string[]; // linked Tasks, newest first
    version: number;
    createdAt: string;
    updatedAt: string;
    closedAt: string | null; // set exactly while the state type is closed
};
```

- Wire shapes live in `packages/haus-api/src/issue.ts`, one schema per type above, validated at
  every boundary; comments, activity and the detail read are in `issue-timeline.ts`, App inputs in
  `issue-input.ts`, and the Agent routes in `issue-agent.ts`. The tRPC feature is
  `apps/server/src/haus-api/issue/` (`list get create update comment editComment linkTask
  unlinkTask setSubscription`), with one stream per event: `issue.onCreated`, `issue.onUpdated`
  (edits, moves, assignment, links, and a parent's sub-issue changes) and `issue.onCommented` for
  every member, and `issue.onSubscriptionUpdated` for the subscriber only.
- `issue.get` answers the detail: the Issue, its sub-issues, comments, activity, the reader's
  subscription, and the pull requests of its linked Tasks (`state` null until the Server has a
  reading).
- `closedAt` is set exactly while the state is `done` or `canceled`, the same check the Task row
  enforces today (`apps/server/src/postgres/schema/tasks.ts:98-101`).
- Every mutation takes `expectedVersion` and fails closed with a conflict. Agent routes may omit
  it and take last-write-wins after bounded retries, as Task routes do today
  (`withImplicitVersion` in `apps/server/src/agent-api/task-route-shell.ts`).
- There is no deletion. Canceled is the end state for work nobody will do.
- The label catalog is today's `task_labels` table
  (`apps/server/src/postgres/schema/task-labels.ts`), shared with Tasks until they drop labels;
  renaming it `issue_labels` waits for that step.
- Issues have no visibility field. Projects are open, so anyone who can read the Project reads
  its Issues.

### States

The five states are fixed and ordered. Starting a Task with `--issue` moves the assigned
Issue to In progress. A manual link, a merge, archival alone and the last sub-issue closing
leave its state unchanged. A person or Agent can edit the state directly.

| State | Type | Meaning |
| --- | --- | --- |
| `backlog` | open | Filed, not yet planned. Assigning here wakes nobody |
| `todo` | open | Planned and ready to start. The default for a new Issue |
| `in_progress` | open | Someone is on it |
| `done` | closed | Finished |
| `canceled` | closed | Will not be done |

### Priority

Capy's four: `urgent`, `high`, `normal`, `low`. `normal` is the default. Queues order by priority,
then by age.

## Codes

- An Issue's code is its Project's key and its number, `GEN-12`. Numbers come from the Project's
  key ledger, which becomes the Issue counter: the `task_keys` table, one row per Project key with
  its `next_number`, allocated by `allocateIssueNumber` under the entry's row lock after the
  Server row lock (`apps/server/src/tasks/task-key-ledger.ts`). Tasks draw from the same counter
  until they stop taking numbers; renaming the table `project_keys` waits for that step.
- `issues` is unique on `(key_id, number)`, written in the same transaction as the allocation.
- A number is never reused. The ledger's `next_number` only rises, so a new Issue never takes a
  code that a Task, a commit trailer or an older Issue once carried. This holds even when
  [a new Project reclaims a deleted Project's key](projects.md#allocating-a-key).
- An Issue keeps its code for life; a Project's key is fixed once its first Issue is filed
  ([projects.md](projects.md#key)).
- Tasks take no numbers ([tasks.md](tasks.md#identity)).

## Assignee and wakes

An Issue has at most one assignee. Assigning a Task links it; linking does not assign. Assigning
an open Issue to an archived Task is refused `ISSUE_ASSIGNEE_ARCHIVED`.

**The woken agent is derived, never stored.** On each change that wakes, the Server computes it
from the assignee in the same transaction:

| Assignee | Woken |
| --- | --- |
| An active Task | That Task's agent |
| A Captain | That Captain |
| An archived Task (only on a closed Issue, see [Archive](#when-a-task-archives)) | Nobody |
| A person | Nobody; the person gets human unread and push |
| None | Nobody |

- The actor never wakes itself, including a Captain whose own Task is the assignee.
- Assigning while the Issue is in `backlog` wakes nobody. Moving an assigned Issue from `backlog`
  to `todo` or `in_progress` wakes as an assignment. Assigning a closed Issue wakes nobody either.
- A Task assignee wakes the Task agent itself, never its Captain.
- Agents subscribe to Issues ([ADR 0067](../docs/adr/0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md)
  decision 5): an Agent (a Captain or a Task's agent) is subscribed when it files the Issue,
  comments on it, or runs `haus issue subscribe`, until `haus issue unsubscribe`. Linked Tasks
  other than the assignee and subscribers are context only.
- A change made by a Captain's own crew Task wakes no one; the Captain hears that Task's turn end
  as a crew finish naming the Issue ([inbox.md](inbox.md#crew-finishes)). Concretely, the crew
  Task's Captain is never woken by it, as assignee or as subscriber.

**What wakes the derived agent.** An assignment to it, a state change, and a comment, each made
by someone else, plus one wake when its Issue's last open sub-issue closes. Title, description,
priority, label and due-date edits are activity only.

**Captain mentions.** On a new comment, an unambiguous `@handle` in prose or an explicit
`agent://` link addresses an active Captain on this Server, including on another Project or a
closed Issue. The Server stores resolved handles as Captain links. Code, quoted blocks, email
addresses and link labels do not address anyone. The assignee, subscription and mention paths
share one event per recipient. The author and crew exclusions still apply. A mention alone
leaves the subscription and assignment unchanged. Edits and earlier comments send nothing.

**What wakes a subscribed Agent.** Each comment and state change made by someone else, as an
`issue_event` with the same identity the assignee's would have. An Agent never hears its own
change. An Agent that is both the derived agent and a subscriber gets one item per change: a
write that already wakes it as assignee (an assignment or an event) queues nothing more for it as
a subscriber (`deriveSubscriberWakes` in `issue-wakes.ts`), and `queueIssueWakes` queues one item
per agent and identity.

**Inbox items** ([inbox.md](inbox.md#issue-items)). Each write derives its items, their recipient
and identity (`apps/server/src/issues/issue-wakes.ts`) and queues them in the same transaction
(`issue-inbox.ts`, through `settleIssueWrite` in `issue-write-effects.ts`); the agents are
dispatched after commit. A comment's `timelineEventId` is the comment id. A closed last sub-issue
is keyed by the parent's id and the child's `state_changed` event id.

- `issue_assignment` replaces `task_assignment`. Identity `issue-assign:<issueId>:<version>`.
  Every queued assignment for one agent rides one run, up to 50, by priority then age, and a busy
  agent gets a count. Reassigning, unassigning, or moving it to `backlog`, `done` or `canceled` before a run takes it retires it
  (`retireIssueAssignments`).
- `issue_event` carries a comment, a state change, or a closed last sub-issue to the derived
  agent, a comment or a state change to each subscribed Agent, and a comment to each mentioned
  Captain. Only that Captain’s copy carries `change.mentioned: true`. Identity
  `issue-event:<issueId>:<timelineEventId>`, per recipient. Coalesced per agent per run, up to 50; a run carries
  assignments or events, never both.
- An assignment or event from another agent spends the automation chain; a person's resets it.

**People.** Assigning someone other than yourself notifies them by iPhone push after the read
grace (`issueAssignmentNotifiedUserId` in `@haus/api`, `apps/server/src/push/issue-push.ts`), and
a comment pushes every subscriber but its author (`issueCommentNotifiedUserIds`). Both ride the
Server-internal `issue.notified` fact; a push that stopped being news during the grace (the Issue
went to someone else, or the person unsubscribed) is dropped. A plain handle does not add a human push recipient. People subscribe to an Issue (Capy's Subscribe) in `issue_subscriptions
(issue_id, user_id | agent_id)`: its creator, its assignee, anyone who comments, and anyone who subscribes by
hand. A subscriber gets human unread for comments and state changes. Each row names exactly one
person or one Agent (`issue_subscriptions_subscriber_shape`, migration
`0177_agent-issue-subscriptions`); an Agent's row is its `agents` id, a Task's agent included.
Push and human unread read only the people's rows.

## Claiming

- `haus issue update GEN-12 --assignee <me|@handle|task:<id>|none> --expect-assignee <none|me|@handle|task:<id>>`
  writes only when the current assignee equals the expected one, else fails `ISSUE_TAKEN` naming
  the holder. Without `--expect-assignee` the write is last-write-wins under `expectedVersion`.
- The verb is `update --expect-assignee`, never `claim`, because a claim is the message lock
  ([claims.md](claims.md)).
- `haus task start --issue GEN-12` (step 5) runs, in one transaction: check the Issue is open,
  in the caller's home Project, and assigned to the caller or to nobody, else fail `ISSUE_TAKEN`;
  create the Task; link it; assign the Issue to it; and queue the Task's first turn, which carries
  the Issue. It moves the Issue to `in_progress`. It takes no `--expect-assignee` flag, because
  the expected assignee is always "the caller or nobody". A note queues the first turn as a chat
  message carrying the Issue. Without a note, the `issue_assignment` queues the sole first turn.
  A backlog Issue needs an explicit note to start work. A retry with the same `requestId` returns the same
  Task. Two Captains can never staff the same Issue.

## When a Task archives

[Task completion](tasks.md#archive) records Done for the named assignment before archive.
The normal Issue activity and subscriber events apply. Haus skips delivery of the closure
to the crew it is archiving. Other linked Issues retain their state.

Archiving a Task ([tasks.md](tasks.md#archive)) hands each open Issue assigned to it back to the
Task's Captain, else to the person who started it, in the archive transaction, with an
`assignee_changed` activity row whose actor is the Server. A closed Issue keeps its archived Task
as assignee for history. Unarchiving the Task does not take the Issues back; someone reassigns
them explicitly. The hand-back wakes and notifies as an assignment by whoever archived the Task
(`apps/server/src/issues/issue-handback.ts`), so a Captain archiving its own Task is not woken by
its own Issues. Reopening a closed Issue whose assignee is an archived Task is refused
`ISSUE_ASSIGNEE_ARCHIVED` too.

## Sub-issues

- `parentId` names another Issue in the same Project. A parent in another Project is refused with
  `ISSUE_PARENT_PROJECT`. Cycles are refused with `ISSUE_PARENT_CYCLE`.
- A sub-issue may have sub-issues. The App shows one level under each Issue, with
  "`closed`/`total` closed".
- A parent's state never moves on its own. When its last open sub-issue closes, the parent's
  derived agent gets one `issue_event`.

## Links and pull requests

- **Tasks.** `issue_task_links (issue_id, task_id, linked_at, linked_by)`. A Task may link several
  Issues and an Issue several Tasks. A crew Task working one Issue displays "GEN-12 · title".
- **Pull requests.** An Issue shows the pull requests of its linked Tasks, plus pull requests
  linked by hand with `haus issue link GEN-12 --pr <url>`. Readings come from the Server's stored
  pull request readings ([github-app-connection.md](github-app-connection.md)). Step 2 builds the
  Task links; hand links and their notices are not built yet, and `link` takes only `--task`.
- **Unlinking.** A Task that holds the Issue cannot be unlinked; reassign the Issue first.
- **Pull request notices.** A change on a pull request (ready for review, checks finished) reaches
  agents only through today's `pull_request` inbox item (`apps/server/src/github/pull-request-wake.ts`,
  identity `<repo>#<number>:<change>:<headSha>`), never as an `issue_event`. Recipients, once per
  identity:
  1. the active Task that attached the pull request first (`task_pull_requests`, oldest row),
     once however many linked Tasks share it;
  2. else, when no active Task holds it, the derived agent of each open Issue that links it by
     hand, once per agent across Issues.

## Comments and activity

**Comments.** `issue_comments (id, issue_id, author, body, parent_comment_id,
reply_to_comment_id, created_at, edited_at)`, Capy's `IssueCommentEncoded`. A body is markdown
with Captain mentions resolved when posted and bare codes linked by the App. Replies stay one
level deep: a reply to a reply is stored under the same top-level comment
(`parent_comment_id`), with `reply_to_comment_id` naming the comment it answers. Authors edit their
own comments.

**Activity.** The timeline is append-only `issue_events`, Capy's `IssueTimelineEventEncoded`
kinds Haus uses: `created`, `state_changed`, `priority_changed`, `assignee_changed`,
`title_changed`, `description_edited`, `parent_set`, `sub_issue_added`, `sub_issue_removed`,
`linked`, `unlinked`, plus Haus's `due_changed` and `labels_changed`. Each row has an actor (an
`IssueActor`, or null for the Server), `from` and `to` where they apply, and the time. The Issue
page shows All or Comments over the activity feed.

## References

A known bare code (`GEN-12`) in chat renders as a clickable tag. The App resolves it against
the Server's Issue list. Code spans, fences and existing Markdown links keep their original
meaning. A reference wakes nobody, posts nothing on the Issue and leaves Task links untouched.
To reach the assignee, comment on the Issue.

## Where Issues show

[Work](../docs/features/issues.md) opens on the board. The List groups the same Issues by
state and hides closed ones by default. In either layout, **Show completed** controls whether
Done and Canceled appear. An explicit Status filter takes priority. A card or row opens a drawer with the Issue’s properties,
description, linked Tasks, pull requests, sub-issues, activity and comment box. Each Issue
also has its own page. The sidebar lists Task conversations. Decisions go to Inbox.

The views are Following, Assigned to me, Created by me, Mentioned and All issues. Following shows the Issues
the reader subscribes to, and Mentioned the ones whose description or a comment carries the
reader's `@handle`: `issue.list` takes `reader: 'subscribed' | 'mentioned'` for both, and the
lens matches nothing for an agent. A person's assigned open Issues show in their lists; there is
no attention tier ([ADR 0038](../docs/adr/0038-inbox-is-unread-not-attention.md)).

## CLI and Agent routes

`haus issue` ([haus-cli.md](haus-cli.md#7a-issue-and-task-families)), served by
`apps/server/src/agent-api/issue-routes.ts`. Any Captain or Task may create Issues in its own
Project and edit any Issue there. Lanes cross by Issue
([ADR 0067](../docs/adr/0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md) decision 4):
`--project <KEY>` files on another Project's board, and there `--assignee` is required and must
be a Captain homed in that Project. A missing assignee is refused `ISSUE_ASSIGNEE_REQUIRED`, and
anyone else (a person, a Captain homed elsewhere, the caller, a Task) `ISSUE_ASSIGNEE_NOT_IN_PROJECT`;
both messages list that Project's Captains (`apps/server/src/agent-api/issue-create-target.ts`).
`--project` naming the caller's own Project files as if it were absent. In another Project an
agent edits and comments on Issues assigned to it, and on Issues it filed it comments and edits
the title and description. A Captain can also use `--reply-to` to answer a comment that
mentioned it. The Server checks the original mention on that Captain’s exact Issue and comment
inbox event. A subscription alone gives no write access. Other writes there are refused
`ISSUE_PROJECT_NOT_HOME`
(`requireIssueWriter` in `issue-refs.ts`). Everyone reads every Issue, and any agent may subscribe
to any Issue.

| Command | What it does |
| --- | --- |
| `issue create --title <t> [--project <KEY>] [--state] [--priority] [--assignee] [--due] [--labels] [--parent <code>]` | Files an Issue in the caller's Project, or with `--project` on another Project's board assigned to one of its Captains, with the description on stdin. Defaults: `todo`, unassigned at home. Subscribes the filer |
| `issue update <code> [--title] [--state] [--priority] [--assignee] [--expect-assignee] [--due] [--labels] [--parent] [--expected-version]` | Edits one Issue |
| `issue list [--all] [--assignee <me\|none\|@handle\|task:<id>>] [--state <states>] [--project <KEY>] [--parent <code>] [--query <text>]` | Defaults to open Issues assigned to the caller, by priority then age, at most 50 rows; `--all`, `--project`, `--parent` or `--query` drop the assignee default. `--assignee crew` arrives with crew Tasks in step 5 |
| `issue show <code>` | The Issue, its sub-issues, links, and newest activity |
| `issue comment <code> [--reply-to <commentId>]` | Posts stdin, subscribes the author and requests `?receipt=mentions` for `queuedCaptainMentions`, the handles queued by mention. Without that query the Server returns only the comment |
| `issue subscribe <code>` / `issue unsubscribe <code>` | Subscribes or unsubscribes the caller (`POST /api/agent/issues/subscription { code, subscribed }`) |
| `issue link <code> (--task <id> \| --pr <url>)` / `issue unlink …` | Links or unlinks a Task or pull request |

## Regression guards

| Contract | Guard |
| --- | --- |
| Codes are unique per key and never reused, under concurrent allocation | `apps/server/test/issue-codes.test.ts` |
| The woken agent follows the assignee table, never the actor, and Backlog wakes nobody | `apps/server/test/issue-wakes.test.ts` |
| `--expect-assignee` refuses a taken Issue with `ISSUE_TAKEN` naming the holder | `apps/server/test/issue-claim.test.ts` |
| `task start --issue` is atomic, idempotent by request id, and sets In progress | `apps/server/test/task-agent-start.test.ts` |
| Archiving a Task hands its open Issues back with an activity row | `apps/server/test/task-archive-issues.test.ts` |
| Assignments coalesce into one run up to 50, and reassigning retires a queued item | `apps/server/test/issue-assignment-delivery.test.ts` |
| A pull request shared by several linked Tasks notifies once | `apps/server/test/pull-request-wake.test.ts` |
| A pull request a person's Task attached first still wakes the agent-started Task | `apps/server/test/pull-request-task-wakes.test.ts` |
| An assignment pushes the person, and a comment pushes every subscriber but its author | `apps/server/test/issue-push.test.ts` |
| Filing in another Project needs one of its Captains as assignee; the filer comments and edits only title and description there; filing and commenting subscribe; a subscriber hears each change by someone else once | `apps/server/test/issue-cross-project.test.ts` |
| A crew Task's change wakes not its Captain, and subscriber events carry `byAgent` for the chain | `apps/server/test/issue-subscriber-wakes.test.ts` |
| A subscription row is exactly one person or one Agent | `apps/server/test/haus-agent-issue-subscriptions-migration.test.ts` |
