---
summary: The Task API and the `taskKey` ledger read (keys number Issues, not Tasks). What a Task record means (short id, archive time, hidden agent, Machine, model, derived activity, follow), the side effects of start, archive, and unarchive, refusal codes, and realtime events.
read_when:
  - calling or changing a `task.*` or `taskKey.*` procedure
  - reading a Task's `agentId`, `captainId`, `computerId`, `model`, `titleCustom`, `activity`, or `followed`
  - subscribing to `task.onCreated`, `task.onUpdated`, or `task.onFollowUpdated`
---

# Tasks API

[ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) is the decision,
[Tasks](../../specs/tasks.md) the contract, and [Tasks](../features/tasks.md) the product view.
Shapes live in `packages/haus-api/src/task.ts`, `task-input.ts`, and `task-short-id.ts`;
procedures in `apps/server/src/haus-api/task/` and `task-key/`, over `apps/server/src/tasks/`.
Every procedure needs an active member of the Server, and every member reads every Task. A
Captain starts crew with `POST /api/agent/tasks/start` ([Agents API](agents.md)).

## What a Task record means

- A Task has no state, priority, due date, labels, assignee, key, or number; those are an
  Issue's. It is active or archived, recorded only in `archivedAt`.
- `shortId` names the Task in URLs (`/tasks/<shortId>`), Agent targets (`task:<shortId>`), and the
  CLI. It is unique per Server.
- `projectId` is fixed at start. `origin` is the message it started from, or null for a filed Task,
  once that message is gone, or for a reader who cannot read its DM.
- A started Task carries its hidden agent (`agentId`), Machine (`computerId`), and model, fixed at
  start, and `captainId` for crew.
- `title` is the first line of the first message until someone renames it (`titleCustom`).
- `activity` derives from the agent's delivery: `working` while a run is active or work waits for
  an online Machine, `waiting` while work waits for an offline one, `failed` after a failed turn,
  else `idle`. A Task that asked a person reads `idle` (ADR 0066).
- `followed` is the reader's own.
- A Task with no `chatId` predates Tasks as places. It reads like any Task and refuses every write.

## Side effects

- `task.start` posts the prompt as the person's first message and queues the agent's first turn.
  The Machine defaults to the Project's default Machine and must be one the person may use. The
  same `requestId` returns the same Task.
- `task.create` files a Task with no agent, followed by the filer. It wakes nobody and posts
  nothing.
- `task.archive` sets `archivedAt`, cancels pending one-time reminders, and resets the agent's
  session under a new generation, so the runner and the Machine drop it.
- `task.unarchive` clears `archivedAt` and bumps the generation again without starting a turn.
  Canceled reminders stay canceled. A person's post in an archived Task unarchives it and wakes
  its agent.
- `taskKey.list` reads the key ledger. Projects create keys
  ([Projects API](projects.md)); the ledger numbers Issues, not Tasks
  ([Issues](../../specs/issues.md#codes)).

## Refusals

| Code | When |
| --- | --- |
| `FORBIDDEN` or `NOT_FOUND` | Not a member of the Server, or the Server is gone |
| `NOT_FOUND` | No Task with that id or short id |
| `CONFLICT` | A stale `expectedVersion`, filing in an archived Project, or restoring a Task whose Project is archived |
| `BAD_REQUEST` | An unknown Project, a write to a pre-place Task, no Machine, a Machine the starter may not use, or a model the runner does not offer |

## Events

Writes publish after commit: `task.created`, `task.updated`, and `task.follow.updated` to the
person whose follow changed. A run starting or settling publishes `task.updated` at the same
version, because `activity` changed. Subscribe with `task.onCreated`, `task.onUpdated`, and
`task.onFollowUpdated` ([Realtime events](../../specs/realtime-events.md)).
