---
summary: Decisions contract (ADR 0066). A Captain or Task brings one named person something that needs them as a `decision` Message backed by a `decisions` row; the addressee answers once with an option or free text as a `decision-reply` inline reply; the asker can withdraw; the Server closes open Decisions when the addressee leaves, the asker retires, or the source closes.
read_when:
  - changing the decisions table, its checks, or the decision and decision-reply Message bodies
  - changing how a Decision opens, is answered, withdrawn, or closed by the Server
  - changing the decision.changed realtime event or the open-Decisions Inbox read
  - changing Agent API routes, tRPC procedures, or haus CLI commands for Decisions
---

# Decisions

A Decision is how an Agent brings one named human member something that needs them (a request,
approval, invite, sign-off, or choice) as one question where the work lives: a Channel, a Captain
chat, or a Task ([ADR 0066](../docs/adr/0066-decisions-are-what-needs-you.md)). The Message is the
transcript record; the `decisions` row owns the question and outcome.

## Data model

Table `decisions` (`apps/server/src/postgres/schema/decisions.ts`); contracts in
`packages/haus-api/src/decision-shared.ts` and `decision.ts`. Invariants:

- One Decision per Message. Deleting the Message deletes the row.
- The addressee is one human member. Membership is revoked, never deleted, so the row survives.
- `question` is one line of 1–80 characters, `evidence` 1–280, `options` 2–4 distinct one-line
  labels of at most 40 (`decisionOptionsSchema`), and `recommended_index` points into them.
- `due_at` is a label only.
- `decisions_close_shape`: `closed_at` is null exactly when `open`; `close_reason` is set exactly
  when `closed`; `close_message_id` exactly when `answered`; `answer_option_index` only when
  answered with an option.
- Media is the Decision Message's own image attachments, at most four.

## State machine

```
open ─┬─ answered   addressee only; posts the decision-reply Message
      ├─ withdrawn  asker only; posts nothing
      └─ closed     Server hook with its reason; posts nothing
```

- Every transition is a guarded single-row `UPDATE … WHERE status = 'open'` under the Server row
  lock; zero rows is `DecisionClosedError`. An answer racing a withdraw or close resolves on the
  row: exactly one wins.
- Nothing reopens or is edited. No skip, remind, or Undo.
- A plain chat message never changes a Decision, even one that repeats an option label.

## Auto-close

`closeOpenDecisions` (`apps/server/src/decisions/close-open-decisions.ts`) runs inside the
transaction that already holds the Server row lock and returns `decision.changed` events for the
caller to publish after commit. It posts nothing and delivers nothing to an Agent.

| Trigger | Reason |
| --- | --- |
| Addressee leaves or is removed | `addressee_left` |
| Asker retired | `asker_retired` |
| Task archived (every archive path, bulk ones included) | `source_closed` |
| Channel archived | `source_closed` |
| Channel deleted (the channel and its Task chats) | `source_closed` |

Archiving a Channel leaves its active Tasks' Decisions open. Stopping an Agent closes nothing; an
answer waits in its inbox. Unarchiving never reopens a Decision.

## Message bodies

`messageBodySchema` has two kinds, projected from the row by `readMessageBodies`:

- `decision`: the Agent's Decision Message. `content` is a Server-composed Markdown fallback that
  starts with the addressee's `user://` mention, so notification and unread need no new case. It
  carries the bold question, the evidence, and the options numbered from 1 with ` (recommended)`.
  Options are numbered from 1 everywhere: the fallback, the cards and their keys, `--recommend`,
  and history lines.
- `decision-reply`: the addressee's inline reply. `content` is the option label verbatim or the
  free text; `optionIndex` is null for free text.

## Realtime

`decision.changed` (`decisionChangedEventSchema`) fires when a Decision opens and on every close.
It notifies; reads own state. `decision.onChanged` always reaches the addressee (so their Inbox
drops a Decision whose Channel was deleted) and otherwise members who can see the chat.

## Agent API

`POST /api/agent/decisions` and `POST /api/agent/decisions/withdraw`
(`apps/server/src/agent-api/decision-routes.ts`).

Create resolves the target like `haus message send` (a Channel, the Agent's own Captain chat, or
its own Task chat) and writes the Message and row in one transaction. It is idempotent by `nonce`
in the target chat: a replay returns the original receipt with `idempotent: true` and no events.

| Refusal | When |
| --- | --- |
| `INVALID_TARGET` (404) | unknown target, a DM, another Captain's or Task's chat |
| `TARGET_READ_ONLY` (409) | the Channel or Task is archived |
| `DECISION_ADDRESSEE_NOT_FOUND` (404) | not an unrevoked human who can read the target; an Agent handle fails closed |
| `INVALID_ARG` (400) | schema violation, or an attachment not ready, not the Agent's, or not an image |
| `CHAT_VIEW_STALE` (409) | someone else wrote in the target since the Agent last read it |
| `DECISION_IDEMPOTENCY_CONFLICT` (409) | the nonce already wrote something different |

A stale view refuses a Decision where an ordinary send holds a draft, because what is new may
already settle the choice. The Agent reads the target and asks again with a fresh nonce.

Withdraw takes the Decision Message id and acts only on a Decision the caller asked; anything else
is `NOT_FOUND`. A closed one is `DECISION_CLOSED` (409), naming its outcome in words, never its id.
Withdraw posts nothing, wakes no one, and publishes `decision.changed`.

## Human API and Inbox

tRPC router `decision` (`apps/server/src/haus-api/decision/`):

- `decision.listOpen` returns the viewer's open Decisions in chats they can still see, oldest
  first, each with its Message and source.
- `decision.answer` (addressee only) posts the inline `decision-reply` and runs the guarded close in
  the same transaction; a failed close rolls the reply back. Non-addressee is `FORBIDDEN`, an
  out-of-range option `BAD_REQUEST`, a closed Decision `CONFLICT` with no message written. A
  replayed nonce returns the original receipt even after close.
- The answer wakes the asker through ordinary delivery with no new inbox kind
  ([inbox](inbox.md#inline-reply-attention)).
- The Inbox entry shows the open count as one badge (desktop rail, iPhone tab), hidden at zero. The
  app icon badge stays the unread chat count.

## CLI

`haus decision ask` and `haus decision withdraw`
(`packages/agent-cli/src/commands/agent-decision.ts`; Manual topic `decisions`).

- `ask` checks every limit before any request, reads evidence from stdin, and mints one nonce per
  invocation. `--recommend` counts from 1.
- Receipts say what the person sees: `ask` that they are notified and the answer arrives as an
  inline reply; `withdraw` that the Decision left their Inbox and nothing was posted.
- History lines carry `[decision status=open to=@ada]` or the outcome (`status=answered option=N`,
  `status=answered text`, `status=withdrawn`, `status=closed reason=…`), and a reply carries
  `[decision answer]`.
- An unknown `body_kind` reads as `text`, and receipt schemas tolerate unknown fields, so a Server
  ahead of or behind the CLI never fails a read
  ([compatibility](computer-release-and-update.md#compatibility)).
