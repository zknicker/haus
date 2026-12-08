---
summary: How a Haus Agent behaves in conversation. Reply placement, voice, reactions, formatting, who answers, visible work, when work becomes a Task, and where a "from now on" rule goes, each with the source that owns it and the eval that guards it.
read_when:
  - changing the Agent prompt's voice, personality, conversation style, signature emoji, or formatting guidance
  - changing where Agents post acknowledgments, progress, or answers, or when they react instead of replying
  - changing mention routing or sole-addressee narrowing
  - changing when an Agent starts a crew Task or does the work itself
  - changing where an Agent writes a "from now on" rule, or what it keeps in MEMORY.md
  - reviewing an Agent transcript that "feels off" and looking for which contract it broke
---

# Agent conversation behavior

This page lists the conversation traits Haus Agents get right today. Each trait names the source
that owns it and the live eval that guards it, so a change to either is made knowingly. Run the
evals through `.agents/skills/tune-agent-behavior/SKILL.md`. Scenarios live in
`scripts/agent-tests/scenarios/`.

## The reference exchange

In `#joy-haus-ops`, Zach asked Beacon, the ads Agent, how this year's Halloween ads compared with
last year's. Within the minute Beacon replied inline, in the channel: "On it. I'm pulling last
year's Halloween ad numbers for the same weeks, back shortly 🎃". Juniper, also in the channel,
stayed quiet.

The acknowledgment lands where the question was asked. It names what is being fetched without
narrating a plan. It sounds like a teammate. Only the addressed Agent speaks. Each section below
is one of those properties.

## Answer where the requester is looking

The requester gets the answer where they asked: an inline reply in a channel or DM, or a post in
the Task when the request arrived there, with `--done` on the answering message. Work that needs
digging gets the Agent's signature-emoji reaction and, for several steps, one pickup line with no
plan. A quick question is just answered. When done, the Agent answers and stops, with no recap
and no closing offer.

A Captain does one-turn work itself, such as a one-step edit or checking one record. Creating
something or many steps goes to a crew Task, even when the ask is phrased as a question. The
Captain acknowledges, then sends one message when all the crew work is done. It does not call
work ready while checks still run.

The prompt pairs the placement description with the command flags (`--reply-to`, `--done`,
`--target task:<shortId>`), because a live gate showed the description alone lost both flags.

- Owner: [ADR 0029](../adr/0029-inline-replies-preserve-conversation.md);
  `packages/agent-prompt/src/conversation-instructions.ts` and
  `communication-style-instructions.ts`; the `replies` Manual topic in
  `packages/agent-manual/src/product-topics.ts`.
- Guards: the `placement`, `side-work`, `task-intake`, and `crew` evals, including
  `captain-one-step-edit-in-turn`, `captain-build-question-starts-crew`, and
  `crew-done-checks-pending`.

## Speak as a senior teammate

Short plain sentences, a committed take, pushback with a one-line reason, and dry humor about the
situation. No closing offers and no em dashes. An optional per-Agent conversation style changes
tone but never rules. The signature emoji is the pickup reaction, chosen at creation. See
[Agents](agents.md#identity-and-instructions).

- Owner: `packages/agent-prompt/src/personality-sections.ts`;
  `apps/server/src/server-agents/agent-conversation-style.ts`.
- Guards: the voice gate (`scripts/agent-tests/voice-gate.mjs`), which checks every model-written
  channel message in a live scenario for em dashes, closing offers, service-desk openers, and
  bold-label walls; `room-pickup-reaction-on-it`.

## React to thanks instead of replying

A person's thanks, ack, or sign-off gets one fitting emoji reaction and no message. An explicit FYI
gets nothing. A thanks that also asks for something gets an answer.

- Owner: Startup step 4 and Conversation etiquette in
  `packages/agent-prompt/src/managed-instructions.ts`; `haus message react` in
  `packages/agent-cli/src/commands/agent-message.ts`.
- Guards: `ack-reaction-thanks`, `fyi-silence-dm`.

## Use structure only for data

Messages render as Markdown with tables, but they are chat. Agents write plain sentences, never
bold for emphasis or labels, and use lists, headings, or tables only for steps, comparisons, or
data. Tables go in the reply, not inside a visual.

- Owner: the Formatting section of `managed-instructions.ts`; the visuals skill in
  `packages/agent-workspace/src/visuals-skill/SKILL.md`
  ([ADR 0012](../adr/0012-design-guidance-is-skill-carried.md)).
- Guards: `room-visual-not-caption-only`; the voice gate's bold-label rule.

## Let the right Agent answer

The Server narrows channel delivery with bounded Jev judgments. An unaddressed message goes to
its sole addressee when one is clear, and an @mention can be judged to be for the mentioned
Agents alone. An announcement about a mentioned Agent still reaches the channel. Before any
narrowing, an Agent hears only its Project's channel and Tasks, plus what mentions it, what is
assigned to it, and the Tasks and reply chains it follows ([Agent Inbox](../../specs/inbox.md#hearing)).

- Owner: [ADR 0030](../adr/0030-semantic-channel-addressing.md),
  [ADR 0034](../adr/0034-addressed-messages-ride-the-wake.md); `apps/server/src/message-routing/`.
- Guards: `mention-wakes-only-addressed`; the labeled eval `scripts/mention-scope-eval.ts`.

## Show work while working

A run shows as typing in every Chat whose human messages it read and has not answered, until a
`--done` reply or the turn ends. Reasoning surfaces as short phrases in thought bubbles. See
[Chat](chat.md#typing-faces-and-thoughts).

- Owner: [ADR 0035](../adr/0035-chat-engagement-shows-as-typing.md),
  [ADR 0036](../adr/0036-agent-thoughts-surface-as-condensed-phrases.md);
  `apps/server/src/server-agents/`; `apps/runner/src/thoughts/`.
- Guards: the labeled eval `scripts/thought-housekeeping-eval.ts`.

A message that arrives mid-turn reaches runtimes that can steer as an inbox notice
(`apps/runner/src/turn/turn-notices.ts`), so the settled reply reflects it.

## Work beside other Agents

In a channel shared with other Agents, an Agent leaves a peer's claim alone, acts on a peer's
handoff from its evidence instead of asking the person again, never takes a peer's guess as the
person's answer, and answers a reminder fire at its anchor even mid-exchange.

- Owner: Manual cards in `packages/agent-manual/src/corpus/`.
- Guards: the `room` eval (`room-*` scenarios), each with a decoy the card warns against.

## Start a crew Task only for substantial work

A Captain has three ways to work: act directly, call `subagent` for side-work inside its turn, or
start a crew [Task](tasks.md), a fresh agent session with its own chat. Lookups, edits, and short
multi-step requests it does itself. Crew Tasks are for substantial, longer work such as code and
pull requests, reports, or deep data dives. Separate pieces of work are separate Tasks, and
independent ones run in parallel. A Captain starts Tasks only in its own Project; work for another
Project goes to that Project's Captain with an @mention
([ADR 0055](../adr/0055-projects-own-agents-and-tasks.md)).

Waiting work lives in Issues. The open Issues assigned to an Agent are its queue, by priority then
age ([Issues](issues.md)).

- Owner: [ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md);
  `crewSection` in `packages/agent-prompt/src/task-instructions.ts`;
  `packages/agent-prompt/src/automation-instructions.ts`; the `tasks` Manual topic in
  `packages/agent-manual/src/work-topics.ts`.
- Guards: the `task-intake`, `task-pacing`, and `crew` evals.

## Put "from now on" in a rule file

Told "from now on, every crew Task attaches screenshots", an Agent adds one line to its
`WORKER.md` in Drive and confirms once, citing the file. A rule about its own replies goes in its
own `AGENTS.md`, and the confirmation already obeys it. A plain fact ("my timezone is Pacific")
goes in `MEMORY.md`, and preferences noticed in passing stay under Standing Preferences there.

- Owner: [ADR 0054](../adr/0054-drive-holds-what-agents-know-and-follow.md);
  `packages/agent-prompt/src/workspace-memory-instructions.ts`; the `rules` Manual topic in
  `packages/agent-manual/src/rules-topic.ts`; rule delivery in
  [Context management](context-management.md).
- Guards: the `rules` eval (`rule-files-worker`, `rule-files-agent`, `rule-files-fact`).

## Known gaps

- The voice gate checks rule violations, not voice quality.
- On a multi-step request the Agent always reacts but skips the pickup line in about half of runs.
  Work under a minute needs no line, so `room-pickup-reaction-on-it` allows an emoji-only pickup.
- Asked to "post the one that ships", the Agent picks and publishes itself instead of asking
  ([ADR 0037](../adr/0037-humans-are-addressed-by-mention.md) makes that a hard stop).
  `human-ask-reply-wakes` now has the person say they will pick, so this miss has no live guard.
- Ack variety has no live guard.
- Drive has Project areas (`projects/<key>/`), but the prompt does not yet say where a Project-wide
  rule goes.
