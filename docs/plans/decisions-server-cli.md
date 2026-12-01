---
summary: Implementation plan for the Server and CLI half of Decisions (ADR 0065) — the decisions table and message bodies, Agent and human write paths, the Inbox list and decision.changed event, auto-close hooks, the haus decision CLI, prompt and Manual changes, and the five build slices.
read_when:
  - building or reviewing Decisions on the Server, the Agent API, or the haus CLI
  - splitting Decisions work across agents (slices, file ownership, order)
  - comparing Decisions with the deleted haus ask implementation
---

# Decisions: Server and CLI plan

Contract: [ADR 0065](../adr/0065-decisions-are-what-needs-you.md). Planned 2026-12-01 at c572fd288.
Keep it simple is the rule; no compatibility code.

## Shape

A Decision is a typed Message body projected from a small `decisions` record (the ADR 0025
pattern `agent-created` uses: `apps/server/src/chats/message-bodies.ts`,
`chats/message-shape.ts` `readBody`). Answer and skip are human-authored inline replies with a
typed body, posted through the existing, unused `TypedSendBody` seam in
`apps/server/src/chats/send-message.ts` (`record` runs in the send transaction), so they wake the
asker through ordinary delivery. Withdraw and auto-close post nothing (ADR 0026); they only change
the card.

## What the deleted `haus ask` teaches (ADR 0037)

Deleted in `189a1f670` (contracts), `7176a008e` (Server: `apps/server/src/asks/*`,
`postgres/schema/asks.ts`, `agent-api/ask-routes.ts`, migration 0052 dropped the table),
`44ac1b209` and `be485f677` (CLI `agent-ask.ts`, `inbox-ask-format.ts`). Read with
`git show 7176a008e^:apps/server/src/asks/create-ask.ts`.

Reuse: the table shape (composite `(server_id, …)` keys, unique message key, settlement-shape
check, partial open index by addressee), idempotent create via the message nonce with conflict on
mismatched replay, `resolveAddressee` (handle, unrevoked membership, `findChatAccess`; an Agent
handle fails closed), the guarded `UPDATE … WHERE status='open' RETURNING` close, local CLI flag
validation with `nextAction` errors, and the `[ask status=… to=@…]` suffix.

Do differently: Ask settled on any reply; a Decision closes only by an explicit addressee action.
2–4 options with an explicit recommended index (Ask: 0–4, first recommended). Add skip, withdraw,
auto-close. No child Thread (ADR 0053): answers are inline replies. No Agent-inbox projection:
reply content plus the inline-reply parent excerpt is enough. Events are published topics
(`realtime/topics.ts`), not durable `chat_events` rows.

## 1. Data model

Table `decisions` (`apps/server/src/postgres/schema/decisions.ts`):

| Column | Notes |
| --- | --- |
| `id` | `dcs_` + 16, `createOpaqueId('dcs')` |
| `server_id`, `chat_id`, `message_id` | unique `(server_id, message_id)`; FK to `chat_messages`, cascade |
| `asker_agent_id` | FK `agents` |
| `addressee_user_id` | FK `server_memberships` |
| `question` | 1–200 chars |
| `evidence` | 1–600 chars |
| `options` | text[], 2–4, non-empty; length and distinctness checked in Zod |
| `recommended_index` | `0 ≤ i < cardinality(options)` |
| `due_at` | nullable; a label only |
| `status` | `open`, `answered`, `skipped`, `withdrawn`, `closed` |
| `close_reason` | `addressee_left`, `asker_retired`, `source_closed`; non-null exactly when `closed` |
| `close_message_id` | FK to the answer/skip reply; non-null exactly when `answered` or `skipped` |
| `answer_option_index` | option answers only |
| `created_at`, `closed_at` | `closed_at` null exactly when `open` |

One close-shape check encodes the "exactly when" rules. Index
`decisions_addressee_open_idx (server_id, addressee_user_id, created_at) where status='open'`.
Media is the Decision message's own image attachments (1–4) through
`attachments/message-attachments.ts`.

Message bodies (`packages/haus-api/src/message-body.ts`): add `decision` and `decision-reply`;
widen `chat_messages_body_kind` (`postgres/schema/chat-messages.ts`).

State machine: `open` → `answered` (addressee, posts reply) | `skipped` (addressee, reason, posts
reply) | `withdrawn` (asker, no message) | `closed` + reason (Server hooks, no message). Every
transition is a guarded single-row UPDATE under `lockServerRow`; zero rows → `DecisionClosedError`.
Nothing reopens.

Transcript: the Decision message's content is a Server-composed Markdown fallback that starts with
the addressee's `[@Name](user://…)`, so `mentionedUserIds` records them and
`messageNotificationReason` returns `mention` with no new case. Answer content is the option label
or the free text; skip content is `Skipped: <reason>`.

## 2. API

Contracts in `packages/haus-api/src/decision.ts`: status, close reason, `decisionSchema`,
`decisionReplySchema`, Agent create/withdraw inputs and receipts, `decisionListOpenInputSchema`,
`openDecisionSchema` (`{ decision, message, source: { kind: channel|captain|task, chatId, name,
taskShortId } }`), `decisionAnswerInputSchema` (option index or text), `decisionSkipInputSchema`
(reason 1–500), `decisionChangedEventSchema` (`{ serverId, chatId, messageId, decisionId,
addresseeUserId, change: opened|closed }`).

Human tRPC (`apps/server/src/haus-api/decision/`): `listOpen` (viewer's open Decisions in visible
chats, `created_at asc`, with source), `answer` and `skip` (addressee only, via `sendChatMessage`
with `typedBody`; `FORBIDDEN` for others, `CONFLICT` when closed, nonce replay via
`replayChatMessage`), `onChanged` (subscription, `deliver: canSeeChat`). Event topic
`decision.changed`, published on open and every close; the App invalidates the card's message and,
for the addressee, `decision.listOpen`.

Agent REST (`apps/server/src/agent-api/decision-routes.ts`): `POST /api/agent/decisions` reuses
`resolveAgentSendTarget` and `sendAgentMessage` with a new optional `typedBody`; refusals
`INVALID_TARGET` (DM or unreachable), `DECISION_ADDRESSEE_NOT_FOUND` (nextAction
`haus server info --humans`), `INVALID_ARG`, `TARGET_READ_ONLY`, `DECISION_IDEMPOTENCY_CONFLICT`.
Apply `assertFreshAgentView`. `POST /api/agent/decisions/withdraw`: asker only, open only.
Agent message view gains a `decision` field; update `openapi.yaml` and regenerate.

CLI (`packages/agent-cli/src/commands/agent-decision.ts`):

```
haus decision ask --target <t> --to @ada --question <text> --option <text> --option <text> \
  [--option …] --recommend <n> [--attachment-id <id>]… [--due <ISO>] [--reply-to <msgId>] <<'HAUSMSG'
<short evidence>
HAUSMSG
haus decision withdraw <messageId>
```

Local validation first. Receipts say what happened and who sees it ("Decision sent to #shop for
@ada… her answer or skip arrives as an inline reply to this message."). History suffix
`[decision status=open to=@ada]`, `[decision answer]`, `[decision skip]`. No `haus decision list`
until evals ask for it.

## 3. Agent delivery

No new inbox item kinds (`agent-delivery/message-recipients.ts` already routes each case): a reply
in a Captain chat reaches the Captain; in a Task chat, the Task agent; in a Channel, the asker as
author of the chain root. A crew Task's skip content carries the Captain's `[@Captain](agent://…)`
so the existing Task hearing rule delivers it. Withdraw and auto-close deliver nothing. Pause or
stop: the reply waits as a queued `human` item.

## 4. Auto-close hooks

`closeOpenDecisions(tx, serverId, filter, reason)` in `apps/server/src/decisions/
close-open-decisions.ts`, returning `decision.changed` events for the caller to publish after
commit.

| Trigger | Hook | Reason |
| --- | --- | --- |
| Addressee leaves or is removed | `servers/remove-member.ts` beside `clearPersonalWork` | `addressee_left` |
| Asker retired | `server-agents/delete-agent.ts` | `asker_retired` |
| Task archived (covers crew archive, Project delete, bulk archive, Machine removal) | `tasks/task-archive.ts` `archiveLockedTask` | `source_closed` |
| Channel archived / deleted | `chats/channel-lifecycle.ts` | `source_closed` |

## 5. Build slices

Order: S1, then S2–S5 in parallel (they share only S1's files).

- **S1 Foundation.** Owns `packages/haus-api` (`decision.ts` + test, `message-body.ts`,
  `index.ts`, `openapi.yaml`, generated types, `haus-agent.json` version bump) and in
  `apps/server`: the `decisions` schema, `schema.ts`, the body-kind check, migration
  (`bun run db:generate -- --name=decisions`, `db:check`), `decisions/decision-shape.ts`,
  `decision-events.ts`, `decision-errors.ts`, `close-open-decisions.ts`, `chats/message-bodies.ts`,
  the `decision.changed` topic, and the `specs/decisions.md` skeleton. Done: projection of seeded
  `decision` and `decision-reply` through `chat.messages`; proof: `@haus/api` check with
  `generate:check`, migration chain test, `bun run release:rehearse-migrations`.
- **S2 Agent write path.** Owns `chats/send-agent-message.ts` (`typedBody` only),
  `decisions/create-decision.ts`, `withdraw-decision.ts`, `agent-api/decision-routes.ts`, route
  registration, `agent-api/message-view*.ts`. Test `apps/server/test/agent-decisions.test.ts`
  (three sources, every refusal, mention recorded, nonce replay/conflict, withdraw rules).
- **S3 Human path and Inbox.** Owns `haus-api/decision/*`, the router mount,
  `decisions/answer-decision.ts`, `skip-decision.ts`, `list-open-decisions.ts`, rows in
  `specs/realtime-events.md` and `specs/inbox.md`. Test `apps/server/test/haus-decisions.test.ts`
  (option and text answers, asker inbox queued in all sources, FORBIDDEN, CONFLICT with no message,
  answer vs withdraw race, plain reply leaves it open, crew skip reaches the Captain, listOpen order
  and visibility, onChanged visibility).
- **S4 Auto-close hooks.** Owns the hook lines and publish plumbing in `remove-member.ts`,
  `delete-agent.ts`, `task-archive.ts`, `channel-lifecycle.ts` and their `haus-api` callers. Test
  `apps/server/test/decision-auto-close.test.ts` (each trigger closes with its reason and emits;
  pause/stop leaves it open; unarchive never reopens).
- **S5 CLI, prompt, Manual, eval.** Owns `agent-decision.ts` + test, CLI registration,
  `agent-format.ts` suffix, `agent-api-schemas.ts`, a `decisions` Manual topic and
  `cli-family-topics.ts`, `specs/haus-cli.md`, and the prompt text. Replace the "ask by @mention"
  teaching (`agent-prompt/src/communication-style-instructions.ts`, `task-session-instructions.ts`,
  `agent-manual/src/product-topics.ts`, `topics.ts`, `corpus/decisions.ts` `when-to-ask-human`)
  with the one rule. Ratchet the size caps, `bun run test:prompt-contract`, then the baseline eval
  through `.agents/skills/tune-agent-behavior`: recall first, then precision, then skip feedback.
  Add the ADR 0037 amendment line.

## 6. Defaults for what the ADR leaves open

- Chart media: images only; a chart is a PNG the Agent renders.
- An answer is an option or free text, not both; extra context is an ordinary message.
- Remind is local to the App and iPhone, no Server state.
- Addressee leaving: the card shows it closed; the asker is not woken.
- A Task archiving itself closes its open Decisions; the archive receipt says how many.
- Widget push on open and close belongs to the iPhone half, hooked on `decision.changed`.
- App and iPhone decoders must treat unknown body kinds as text or ship together.
- Regenerate the migration number on rebase if another lands first.
