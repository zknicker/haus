# Haus Agent Model

If this disagrees with the code, trust the code and fix this file.

- **Session**: one Agent's continuous context across every chat. A chat is never a session boundary.
- **Turn**: one execution inside that session.
- **Server**: owns messages, pending delivery, cursors, reads and routing.
- **Runner**: runs the turn beside the Server and builds what the model reads.
- **Computer**: runs the turn's tools. It holds no inbox and calls no model.
- **Journal**: evidence about a turn, not the conversation.

## Core Invariants

1. One Agent has one persistent session and runs at most one turn at a time across all Chats.
2. A pulled envelope carries its exact target, message identity, timestamp, sender, and body.
3. A turn answers the envelopes it was given or pulled, even though earlier work from other chats is
   still in its context.
4. Content-free notices are wake signals, not user requests and not message bodies.
5. An identity already made model-visible by delivery or an explicit read must not re-enter later as
   stale current work.
6. Delivered, seen by the model and fresh are three different states. `agent_inbox` state `seen` and
   the cursors record what reached the model; a delivered frame alone does not.
7. A pull may batch pending targets, but each target stays independently addressable.
8. Agents speak through the Haus CLI. A floating execution turn anchors to the Agent
   session, not an arbitrary Chat.
9. Canonical Chat history remains in Haus Server and is recoverable through read/search/check tools.
   Session continuity does not require replaying every Chat transcript on each turn.
10. Sends resolve Server-owned Agent routing and the assigned Computer. Frontends do not invent
    Computer, session, or execution-runtime routing ids.

## Read These First

`CONTEXT.md` for terms and `docs/decisions.md` for behavior that is deliberate. Then the code that
owns each step:

- What wakes an Agent: `apps/server/src/agent-delivery/`
- How a turn starts and runs: `apps/runner/src/turn/` and `dispatch/`, then `claude/`, `codex/` or `antigravity/`
- What the model reads: `packages/agent-prompt/src/`
- What a send does: `apps/server/src/agent-api/message-send-route.ts`

## High-Value Test Oracles

### Cross-Chat grounding

The Agent performs a task in Chat A. The same Agent then receives a simple greeting or unrelated
question in DM B. Its global session still contains A, but the new concrete envelope names B and is
presented exactly once as the current request. A deterministic test proves input structure and
ordering; a separate behavioral eval may prove the turn acts on B rather than volunteering A's task
status.

### Busy notice, then a new turn

While an Agent is busy, waiting messages show up only as a notice without bodies, at a safe tool
boundary. A notice moves no cursor and is not a request. If the turn ends first, the messages start the
next one. That run is `concrete` (bodies in its input) or `notice` (`new-run-plan.ts`), and a `notice`
run can still pull waiting bodies into its opening (`composed-drain.ts`). So record the input the model
really got: cleaning up a stored notice is not enough if the live session already has it.

### Multi-target batch

Messages pending in Chats A and B are pulled together. Each retains its own target and identity;
reading or responding to one cannot consume, redirect, or mark visible the other.

## Common False Fixes

- Replacing the global session with per-Chat sessions.
- Clearing session history whenever the target changes.
- Treating a wake notice as evidence that no concrete work exists.
- Replaying complete per-Chat histories to compensate for an inbox accounting bug.
- Merging or routing participants by display label.
- Teaching the prompt around malformed or duplicated delivery rather than repairing delivery.
- Using a spy-call assertion when a real temp database or focused state-machine test can prove the
  ledger behavior.
