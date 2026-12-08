---
status: accepted
summary: Each Captain owns one persistent session spanning every chat it is in, runs one turn at a time, and keeps it until a person resets it or its harness changes. Chat history is canonical; turns are execution evidence. Recycling sessions on a cold wake was measured and rejected.
read_when:
  - changing agent session ownership, rotation, reset, or model switching
  - changing how agent turns are scheduled across chats
  - changing the seen ledger, catch-up, or action gating
  - proposing a time-based or cache-based session reset
---

# ADR 0011: Agents Own One Global Session

## Context

Haus first gave each Agent one session per chat it sat in. One Agent in three chats had three
model contexts that could not remember each other. That made it a disposable assistant, not a
teammate. Raft ships one persistent session per agent across every channel and DM, with a
per-chat seen ledger, no scheduler beyond the inbox, no scheduled rotation, and resets only by
a person.

## Decision

**One Captain owns one persistent session spanning all its chats.**
[specs/sessions.md](../../specs/sessions.md) is the contract. A Task is its own hidden agent
with one session over its own chat ([ADR 0062](0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).
Sessions live on the runner ([ADR 0057](0057-agents-run-on-the-server-and-machines-run-their-tools.md)).

- **No trust domains.** What an Agent learns anywhere is its own knowledge. Confidentiality is
  taught discretion, not architecture. Hard isolation, when needed, is a separate Agent.
- **One turn at a time.** Mid-turn traffic reaches the live turn through busy delivery.
  Parallelism comes from more agents, not forked context.
- **Offer once per pending set.** Pending traffic starts or steers a turn with a content-free
  notice. Unpulled rows stay queryable but do not start another turn for the unchanged set.
- **Seen ledger and action gating.** The Server records what each session has provably seen per
  chat. A send into a chat with unseen messages is held with those messages attached.
- **No age- or idle-based rotation.** A session lives until a person resets it, the Agent's
  harness or model changes, or its stored resume state is rejected. Recovery rotates the
  generation and cold-starts once, and the fresh context says that earlier context was not
  restored. Engine-native compaction and memory carry long-horizon continuity.
- **Resets are human actions.** Restart resumes the current session. Session reset starts fresh
  context. Full reset also clears the Agent's workspace and memory. Identity, memberships,
  authored history, and configuration persist.
- **Stop is persistent.** It interrupts the live turn and keeps messages and reminders from
  waking the Agent until a person starts it again. Pending work stays durable.
- **Model selection is per Agent**, never per chat.
- **Chat history is canonical; turns are evidence.** What people read is ordinary Chat messages
  authored by the Agent. Durable chat and realtime contracts are Haus-native, never a vendor's
  stream format. An interrupted turn never corrupts chat history.

## Consequences

- An Agent busy with a long turn is busy everywhere. Stop and busy delivery are the interrupts.
- Chain budgets and turn outcomes count per Agent.
- The prompt teaches cross-chat awareness and DM discretion.
- The privacy caveat is documented, not engineered: models resist deliberate extraction less
  reliably than people.

## Rejected: recycle on cold wake

Measured 2026-10-06. Raft's flagged option starts a fresh session after an idle gap with a large
context, seeded from memory and a constructed briefing. On Claude Code it made the wake turn
about 3.6 times cheaper, because the prompt cache expires after an hour. On Codex the cache was
still warm, and the first recycled turn took about twice as long because the briefing lacked the
files the next step needed. Blind grading found no continuity loss.

We keep one session because the briefing is a hand-built rival to engine-native compaction that
needs per-runtime tuning. Revisit if usage limits bind, starting with triggering the engine's own
compaction shortly before the cache expires.
