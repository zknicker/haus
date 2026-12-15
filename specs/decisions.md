---
summary: Decisions (ADR 0066) — a Captain or Task brings one named person each thing that needs them (request, approval, invite, sign-off, or choice), as a `decision` Message body backed by a `decisions` row; the addressee answers once with an option or free text as a `decision-reply` inline reply; the asker can withdraw; the Server closes open Decisions when the addressee leaves, the asker retires, or the source closes. Data model, state machine, body kinds, and the `decision.changed` event.
read_when:
  - changing the decisions table, its checks, or the decision and decision-reply Message bodies
  - changing how a Decision opens, is answered, withdrawn, or closed by the Server
  - changing the decision.changed realtime event or the open-Decisions Inbox read
  - adding Agent API routes, tRPC procedures, or haus CLI commands for Decisions
---

# Decisions

Contract: [ADR 0066](../docs/adr/0066-decisions-are-what-needs-you.md). Build plan:
[decisions-server-cli](../docs/plans/decisions-server-cli.md).

A Decision is how an Agent brings one named human Server member something that needs them (a
request, approval, invite, sign-off, or choice), as one question in the conversation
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

## Auto-close

Each hook calls `closeOpenDecisions` inside the transaction that already holds the Server row
lock, adds the returned events to what it already returns, and its caller publishes them after
commit. Nothing is posted to a chat and nothing is delivered to an Agent.

| Trigger | Hook | Filter | Published by |
| --- | --- | --- | --- |
| Addressee leaves or is removed | `removeServerMember` (`servers/remove-member.ts`) | `{ addresseeUserId, reason: 'addressee_left' }` | `member.leave`, `member.remove` |
| Asker retired | `deleteAgent` (`server-agents/delete-agent.ts`) | `{ askerAgentId, reason: 'asker_retired' }` | `agent.delete` |
| Task archived | `archiveLockedTask` (`tasks/task-archive.ts`), in the Task's `events` | `{ chatIds: [taskChatId], reason: 'source_closed' }` | every Task write commit: `task.archive`, the Agent archive route, and the bulk archives (Captain retirement's crew, Project delete, Machine removal) |
| Channel archived | `archiveChannel` (`chats/channel-lifecycle.ts`) | `{ chatIds: [channelId], reason: 'source_closed' }` | `chat.archiveChannel` |
| Channel deleted | `deleteChannel` (`chats/channel-lifecycle.ts`) | `{ chatIds: [channel and its Task chats], reason: 'source_closed' }` | `chat.deleteChannel` |

Archiving a Channel leaves its active Tasks and their Decisions open. Stopping an Agent closes
nothing; an answer waits in its inbox. Unarchiving a Task or Channel never reopens a Decision.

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
`AgentDecisionWithdrawResponse`), in `apps/server/src/agent-api/decision-routes.ts`.

Create (`decisions/create-decision.ts`) resolves the target like `haus message send`
(`resolveAgentSendTarget`: a Channel, the Agent's own Captain chat, or its own Task chat) and
writes the `decision` Message and its row in one transaction through `sendAgentMessage`'s typed
body. Message `content` is the Server-composed fallback: the addressee's `[@handle](user://…)`
mention and the bold question, then the evidence, then options as a numbered list (`1. …` to
`4. …`) with ` (recommended)` after the recommended one. The fallback, Inbox shortcuts, iPhone cards, `--recommend` and the history
suffix number options from 1. Chat buttons display the option text and send its original index. The mention is what notifies the addressee and marks
the Chat unread for them (`mention`). After commit it publishes `message.created` and
`decision.changed` (`opened`) and wakes recipients as a send does. Image attachments (at most four)
ride on the Decision Message. The request is idempotent by `nonce` in the target Chat: the same
Decision replays the original receipt with `idempotent: true` and no new events.

| Refusal | When |
| --- | --- |
| `INVALID_TARGET` (404) | Unknown or unreachable target, a DM, another Captain's or Task's chat |
| `TARGET_READ_ONLY` (409) | The target Channel is archived, or the target Task is archived (`tasks.archived_at`; a run still in flight after archive cannot open a Decision there) |
| `DECISION_ADDRESSEE_NOT_FOUND` (404) | The handle is not an unrevoked human member who can read the target; an Agent handle fails closed. The message names the handle and target (`@bo is not a person who can read #shop.`); `nextAction`: `haus server info --humans` |
| `INVALID_ARG` (400) | The body breaks the contract schemas, an attachment is not ready and the Agent's own, or is not an image |
| `CHAT_VIEW_STALE` (409) | Someone else wrote in the target since the Agent last read it (`assertFreshAgentView`); `nextAction` says to read the target |
| `DECISION_IDEMPOTENCY_CONFLICT` (409) | The nonce already wrote a different message or Decision |

A stale view refuses a Decision where an ordinary send holds it. `haus message send` runs
`readFreshnessHold`: it keeps the draft, shows up to three unseen messages inline, and offers
`--send-draft`. A Decision posts nothing and returns `CHAT_VIEW_STALE`, the creation gate Agent
creation uses, because what is new may already settle the choice; the Agent reads the target and
decides again with a fresh nonce. The Decisions eval shows real turns do not hit it; revisit (return
the unseen messages in the refusal) only if Agents stall on the extra read.

Withdraw (`decisions/withdraw-decision.ts`) takes the Decision Message's id, full or short, and
acts only on a Decision the calling Agent asked: anything else is `NOT_FOUND` (404). An open
Decision becomes `withdrawn` with `closed_at` set; a closed one is `DECISION_CLOSED` (409),
naming its outcome in words, never its `dcs_` id ("That Decision was already answered."). Its
`nextAction` points an answered one at `haus message read --target "<target>"`, where the answer is
the inline reply, and any other one at asking again. Withdraw posts no Message and wakes
no one; it publishes `decision.changed` (`closed`). The receipt names the Decision's target.

The Agent message view carries `decision` (`MessageDecision`) on a Decision Message: id, status,
addressee handle, question, evidence, options, recommended index, due time, close reason, and
the answered option index.

## Human API and Inbox

tRPC router `decision` (`apps/server/src/haus-api/decision/`), product logic in
`decisions/answer-decision.ts` and `decisions/list-open-decisions.ts`.

| Procedure | Behavior |
| --- | --- |
| `decision.listOpen` (query, any member) | The viewer's open Decisions in chats they can still see (`visibleChats`, not deleted), `created_at` ascending, each with its Decision Message (the transcript projection) and source: `channel` (name), `captain` (the Captain's display name), or `task` (title and `taskShortId`). |
| `decision.answer` (mutation, addressee only) | Posts the answer through `sendChatMessage` as an inline reply to the Decision Message with a `decision-reply` body. `content` is the option label verbatim or the free text. The typed body's `record` rereads the row in the send transaction, checks addressee, same chat, option range, and `open`, then runs the guarded close (`answered`, `close_message_id`, `answer_option_index`, `closed_at`); a failed close throws and rolls the reply back. Returns the message receipt. Publishes `message.created` and `decision.changed` (`closed`) after commit. |
| `decision.onChanged` (subscription) | `decision.changed`, delivered to current members: always to the addressee, so their Inbox drops a Decision whose Channel was deleted, and otherwise by `canSeeChat`. |

Refusals: a non-addressee is `FORBIDDEN`; an unknown id is `NOT_FOUND`; an option index out of
range is `BAD_REQUEST`; a Decision no longer open is `CONFLICT` and writes no message. Replaying
the same nonce returns the original receipt (`idempotent: true`) even after the Decision closed,
and publishes nothing. A plain reply, even one that repeats an option label, leaves the Decision
open.

The way into the Inbox shows the length of `decision.listOpen` as a count badge, once: an accent
badge on the desktop icon rail's Inbox link (ADR 0066 rule 6), and the system tab badge on the iPhone's
Inbox tab. No badge shows at zero. The app icon badge stays the unread Chat count.

The answer wakes the asker through ordinary delivery with no new inbox kind
([inbox](inbox.md#inline-reply-attention)). An answer racing a withdraw or Server close resolves
on the row: exactly one guarded `UPDATE` wins.

## CLI

`packages/agent-cli/src/commands/agent-decision.ts`; Manual topic `decisions`.

```
haus decision ask --target <t> --to @ada --question <text> --option <text> --option <text> \
  [--option …] --recommend <n> [--attachment-id <id>]… [--due <ISO>] [--reply-to <msgId>] <<'HAUSMSG'
<evidence>
HAUSMSG
haus decision withdraw <messageId>
```

- `ask` checks every limit before any request: a valid handle (`--to @ada` and `--to ada` are the
  same), a one-line question of at most 80 characters, 2–4 distinct one-line options of at most 40,
  `--recommend` from 1 to the option count (sent as the zero-based `recommendedIndex`), at most four
  distinct attachment ids, an ISO `--due` with a zone, and 1–280 characters of evidence on stdin.
  A refusal is `INVALID_ARG` (`MISSING_CONTENT` for empty stdin) with a next action. Each
  invocation mints one nonce.
- The `ask` receipt names the target, the addressee, and the Message ID, and says the person is
  notified, the Decision stays in their Inbox until they answer, and the answer arrives as an
  inline reply to it.
- The `withdraw` receipt says the Decision left the person's Inbox, its card shows it withdrawn,
  and nothing was posted.
- History and delivery lines carry `[decision status=open to=@ada]`. A closed Decision carries
  its outcome: `status=answered option=N` (counted from 1), `status=answered text` for a free
  answer, `status=withdrawn`, or `status=closed reason=<close reason>`. A `decision-reply` line
  carries `[decision answer]`.
- A `body_kind` the CLI does not know reads as `text` (its `content` is the readable fallback), so
  a Server ahead of or behind the CLI never fails a whole read page.
- The receipt schemas the CLI parses tolerate unknown fields
  (`packages/agent-cli/src/agent-api-schemas.ts`), per [the CLI wire rule](haus-cli.md#8-server-api-apiagent).
