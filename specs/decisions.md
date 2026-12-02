---
summary: Decisions (ADR 0065) — a Captain or Task asks one named person to choose, as a `decision` Message body backed by a `decisions` row; the addressee answers once with an option or free text as a `decision-reply` inline reply; the asker can withdraw; the Server closes open Decisions when the addressee leaves, the asker retires, or the source closes. Data model, state machine, body kinds, and the `decision.changed` event.
read_when:
  - changing the decisions table, its checks, or the decision and decision-reply Message bodies
  - changing how a Decision opens, is answered, withdrawn, or closed by the Server
  - changing the decision.changed realtime event or the open-Decisions Inbox read
  - adding Agent API routes, tRPC procedures, or haus CLI commands for Decisions
---

# Decisions

Contract: [ADR 0065](../docs/adr/0065-decisions-are-what-needs-you.md). Build plan:
[decisions-server-cli](../docs/plans/decisions-server-cli.md).

A Decision is one question an Agent puts to one named human Server member in the conversation
where the work lives: a Channel, a Captain chat, or a Task. The Message is the transcript record;
the `decisions` row owns the question and its outcome.

## Data model

Table `decisions` (`apps/server/src/postgres/schema/decisions.ts`). Contracts live in
`packages/haus-api/src/decision-shared.ts` (record and bodies) and `decision.ts` (inputs,
receipts, Inbox row, event).

| Column | Rule |
| --- | --- |
| `id` | `dcs_` + 16 opaque characters |
| `server_id`, `chat_id`, `message_id` | the Decision Message; unique per Server; deleting the Message deletes the row |
| `asker_agent_id` | the Agent that wrote it |
| `addressee_user_id` | one human Server member; membership is revoked, never deleted, so the row survives |
| `question` | 1–80 characters, one line |
| `evidence` | 1–280 characters |
| `options` | 2–4 distinct one-line labels of at most 40 characters, no description |
| `recommended_index` | an index into `options` |
| `due_at` | optional; a label only |
| `status` | `open`, `answered`, `withdrawn`, `closed` |
| `close_reason` | `addressee_left`, `asker_retired`, `source_closed`; set exactly when `closed` |
| `close_message_id` | the answer reply in the same Chat; set exactly when `answered` |
| `answer_option_index` | the chosen option; null for a free answer and on every other status |
| `created_at`, `closed_at` | `closed_at` is null exactly when `open` |

`decisions_close_shape` encodes the "exactly when" rules. Per-option length, line breaks, and
distinctness are enforced by `decisionOptionsSchema` at every write and read.
`decisions_addressee_open_idx` serves the Inbox read of one person's open Decisions in arrival
order. Media is the Decision Message's own image attachments (at most four).

## State machine

```
open ─┬─ answered   addressee only; posts the decision-reply Message
      ├─ withdrawn  asker only; posts nothing
      └─ closed     Server hook with its reason; posts nothing
```

Every transition is a guarded single-row `UPDATE … WHERE status = 'open'` under the Server row
lock; zero rows is `DecisionClosedError`. Nothing reopens, nothing is edited, and there is no skip,
remind, or Undo. A plain chat message never changes a Decision.

`closeOpenDecisions(tx, serverId, filter)` (`apps/server/src/decisions/close-open-decisions.ts`)
is the bulk Server close. The filter names its reason: `{ addresseeUserId, reason:
'addressee_left' }`, `{ askerAgentId, reason: 'asker_retired' }`, or `{ chatIds, reason:
'source_closed' }`. It touches only open rows and returns one prepared `decision.changed` event
per closed row for the caller to publish after commit.

## Message bodies

`messageBodySchema` (`packages/haus-api/src/message-body.ts`) gains two kinds, both projected by
`readMessageBodies` (`apps/server/src/chats/message-bodies.ts`) from the `decisions` row:

| Kind | Body | Message |
| --- | --- | --- |
| `decision` | `{ kind, decision: Decision }` | The Agent's Decision Message. `content` is a Server-composed Markdown fallback starting with the addressee's `[@Name](user://…)` mention, so notification and unread need no new case. |
| `decision-reply` | `{ kind, reply: { decisionId, optionIndex, outcome: 'answered' } }` | The addressee's inline reply to the Decision Message. `content` is the option label or the free text. `optionIndex` is null for a free answer. |

`Decision` is a union on `status`: `answered` carries `answerMessageId`, `answerOptionIndex`, and
`closedAt`; `withdrawn` carries `closedAt`; `closed` carries `closedAt` and `closeReason`.

The Agent message view (`openapi.yaml` `ChatMessage`) carries `body_kind` and, on a Decision
Message, a snake_case `decision` field (`MessageDecision`).

## Realtime

Topic `decision.changed` (`decisionChangedEventSchema`): `{ serverId, chatId, messageId,
decisionId, addresseeUserId, change: opened | closed }`, published when a Decision opens and on
every close. The event notifies; reads own the state.

## Agent API

`POST /api/agent/decisions` (`AgentDecisionCreateRequest` → `AgentDecisionCreateResponse`) and
`POST /api/agent/decisions/withdraw` (`AgentDecisionWithdrawRequest` →
`AgentDecisionWithdrawResponse`). Refusals and behavior: to be written with the routes.

## Human API and Inbox

To be written with `decision.listOpen`, `decision.answer`, and `decision.onChanged`.

## CLI

To be written with `haus decision ask` and `haus decision withdraw`.
