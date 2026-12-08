---
summary: What an Agent's model sees and when its session changes. Composed instructions, MEMORY.md and AGENTS.md rule delivery in the turn input, session rotation, compaction, and the Context section on the hover card.
read_when:
  - changing composed Agent instructions or what reaches the turn input
  - changing how MEMORY.md or the AGENTS.md rule layers reach a turn, or their receipts
  - changing session resume, reset, rotation, model switching, or recovery
  - changing compaction or the Idle compaction Server setting
  - changing the hover card's Context section or what it counts
---

# Context management

Every Agent has one global model session that spans every Chat it is in
([Sessions](../../specs/sessions.md)). Per-turn message delivery is an inbox concern; see
[Agent Inbox](../../specs/inbox.md). The runner composes and runs turns; see
[Runtime drivers](../../specs/runtime-drivers.md).

## What the model sees

- **Composed instructions.** The product contract from `packages/agent-prompt`, the Agent's
  description, personality, optional conversation style, assigned skills, and tool guidance.
  Every model gets the same contract, with no per-model steering. The instructions are the one
  system prompt of every turn, so a changed prompt takes effect on the next turn without rotating
  the session ([Sessions](../../specs/sessions.md#instruction-updates)).
- **Rule layers.** `drive/haus/AGENTS.md`, then the home Project's
  `drive/projects/<key>/AGENTS.md`, then the Agent's own `drive/agents/<handle>/AGENTS.md`. Each
  layer arrives in the turn input only when its content changed since this session last received
  it. A deleted layer is announced once
  ([ADR 0054](../adr/0054-drive-holds-what-agents-know-and-follow.md)). `planRulesDelivery` in
  `packages/agent-prompt/src/rules-delivery.ts` decides.
- **Memory.** `drive/agents/<handle>/MEMORY.md` arrives after the rules, again only when it
  changed. Past `memoryWarningCharacters` it carries a notice asking for a tidy. Past
  `memoryCharacterCap` it is cut at a line and the notice asks for a rewrite now
  (`packages/agent-prompt/src/memory-block.ts`,
  [ADR 0065](../adr/0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)).
- **Everything else** the Agent reads itself: other Drive notes, workspace files, and older Chat
  history through the `haus` CLI. No runtime loads `AGENTS.md`, `CLAUDE.md`, or settings from the
  workspace or the operator's home. The Claude harness launches with `settingSources: []`
  (`apps/runner/src/claude/claude-launch.ts`).

Rule and memory receipts advance only after a turn that carried the file or whose own edits
produced it. A fresh session or a compaction clears them, so the next turn carries every file
again.

## When the session changes

- A fresh session starts only at creation, on a runtime, model, or reasoning-effort switch, on a
  manual session reset, or once after the runtime rejects a stored resume state. Age and idle time
  never rotate it.
- A configuration change never interrupts a running turn. The turn finishes with its old settings,
  then the next turn uses the new ones.
- A rotation posts nothing in any Chat. It is stamped on the Agent's messages as
  `sessionGeneration`.
- A bootstrap or turn failure keeps the session so a later delivery can retry. Computer never
  silently discards conversation context.
- A fresh session with pending work opens with that work. `Start.` opens it only when nothing is
  pending.
- A new Agent's first run carries a one-time instruction to introduce itself in `#all`.
- **Session reset** keeps Drive, skills, identity, and history. **Full reset** moves the Agent's
  Drive area to Recently deleted, clears local state, and reseeds starter `MEMORY.md`,
  `AGENTS.md`, `WORKER.md`, and the factory-managed skills.
- Haus runs no scheduled, unprompted turns
  ([ADR 0052](../adr/0052-memory-is-one-capped-file-and-heartbeats-retire.md)).

## Compaction

The runtime compacts a session that nears its context window during a turn. With the Server
setting **Idle compaction** on (Settings → General, off by default), the runner also compacts a
parked Claude session after it idles, so the next turn resumes from a short summary instead of
paying for a cold, very long prefix
([Idle compaction](../../specs/runtime-drivers.md#idle-compaction)). A turn that
arrives mid-compaction waits for it. The compaction counts in [Usage](usage.md) as the Agent's
own turn. Facts stated plainly survive a summary; detail buried in bulk tool output may not.

## What people see

A Captain's hover card has a **Context** section: tokens used over the compaction threshold, a
stacked bar, a row each for System prompt, Tools, Skills, Rules and memory, and Conversation, and
**Compact at** over the model's window. One global session means every view shows the same
numbers. An idle compaction updates it at once. The section hides until the session reports its
first snapshot. How each row is counted is in [Sessions](../../specs/sessions.md#context).

The Server stores desired configuration and history. Computer stores effective session state.
The App shows that distinction instead of guessing session health from process presence.
