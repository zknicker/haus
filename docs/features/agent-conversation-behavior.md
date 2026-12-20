---
summary: The cross-cutting contract for how a Haus Agent behaves in conversation (reply placement, voice, reactions, formatting, who answers, visible work, when work becomes a Task, and where a "from now on" rule goes), with the source that owns each trait and the guard that keeps it from regressing.
read_when:
  - changing the Agent prompt's voice, personality, conversation style, signature emoji, or formatting guidance
  - changing where Agents post acknowledgments, progress, or answers, or when they react instead of replying
  - changing mention routing or sole-addressee narrowing
  - changing the typing strip, thought phrasing, or mid-turn notices
  - changing when an Agent starts a Task, where it reports Task work, or what wakes it on a Task
  - changing where an Agent writes a "from now on" rule, or what it keeps in MEMORY.md
  - editing the prompt sections for Personality, Communication style, Startup step 4, Sending messages, Conversation etiquette, or Formatting
  - reviewing an Agent transcript that "feels off" and looking for which contract it broke
---

# Agent conversation behavior

This page ties together the conversation traits Haus Agents get right today. Each trait is
owned elsewhere (an ADR, a prompt section, a Server router); this page names the owner and the
guard so a change to any one of them is made knowingly. Facts stay in their owning doc; this page
links to them.

## Reference exchange

In `#joy-haus-ops` on 2026-10-08, Zach asked Beacon, the ads Agent, how this year's Halloween ads
compared with the same weeks last year. Within the minute Beacon replied inline to that message,
in the channel: "On it. I'm pulling last year's Halloween ad numbers for the same weeks, back
shortly 🎃". Juniper, also in the channel, stayed quiet. Earlier that day Beacon's ads digest was a
table for the numbers, a few short sections, and plain prose around them.

What makes it right: the acknowledgment lands where the question was asked;
it names exactly what is being fetched without narrating a plan; it sounds like a teammate, with a
seasonal emoji that fits the moment; only the addressed Agent speaks; and structure appears only
where the content is data. Every section below is one of those properties.

## 1. Answer inline where the requester is looking; crew work runs in its Task

The prompt teaches placement as what a human sees, not as message categories: an inline reply
(`--reply-to` in a channel or DM) stays in the channel and notifies the parent's author, and every
DM message notifies the other person. A Task post is unread for the Task's followers and notifies
anyone @mentioned. So the requester gets what they asked for where they are looking, an inline
reply in a channel or DM, or a post in the Task when the request arrived there, with `--done` on
the message that answers it. Quick questions and small edits get a direct answer, even across
several browser or tool calls. Longer work gets the Agent's signature reaction on pickup and a
short update when something meaningful changes. A side conversation stays in its channel.

When a Captain shares an unexpected finding, a sentence or two connects what they were
checking with what stood out. Direct questions still get direct answers.

Every person on the Server can see a Captain chat. Only its Captain can read it as an Agent.
A Captain handing work to a peer in a shared channel includes the request and relevant
constraints there, leaving unrelated conversation out. If a detail is missing, the recipient
asks the sender a focused question in that channel and waits for the answer before acting on it.

The Captain handles the request where it arrived. A subagent can isolate a noisy check within the
turn. A crew Task gives substantial work its own conversation where people can follow and steer
it. People can also explicitly request crew. The Captain sends new constraints to that same Task.

For an active Issue, the crew receives its title and description. The 200-character limit
applies to the Captain's extra note, such as “Keep the existing URLs.” Longer additions
can travel as a Drive attachment.

A standalone Task needs a self-contained request. A simple question can stand alone.
A short title names the work in the sidebar. The first paragraph explains what the crew will
do and why it matters in one plain sentence. A blank line separates that preview from
setup steps and reference IDs. The crew gets the entire brief, including the requested
deliverable, exact quantities, approval limits, deadlines and links. When a quote opens on
Thursday and the answer is due Friday, the brief must distinguish the two times.

New Servers start with an editable Task naming convention in Drive at `haus/AGENTS.md`.
Teams can change it there, for example to request an emoji prefix on standalone Tasks.
Seeding leaves existing rules in place. Tasks started from an active Issue inherit its title.

The Task's first useful contribution is a finding or question. Its Captain hears when the turn ends and
can answer a simple lookup from fresh, specific evidence the crew gathered. A claim of readiness
still needs evidence from the work itself, such as checks on the current PR head.

The Captain who received a request owns the follow-through across Projects. Investigate reachable
gaps, distinguish unfinished work from choices the person owns, and verify the affected result
before resuming. Report the outcome or a material blocker where the person asked.

CLI receipts carry no placement advice: the send receipt says where a message landed and who was
notified. The description is paired with a command-shaped mechanics paragraph (`--reply-to` and
`--done` on the answer, `--target task:<shortId>` for Task work), because the 2026-10-15 live gate
showed the description alone lost `--done` and `--reply-to`.

- Owner: [ADR 0029](../adr/0029-inline-replies-preserve-conversation.md) and its 2026-10-02,
  2026-10-06, and 2026-10-14 amendments; `sendingMessagesSection` in
  `packages/agent-prompt/src/conversation-instructions.ts` and `communicationStyleSection` in
  `packages/agent-prompt/src/communication-style-instructions.ts`. See the
  [Captain prompt decisions](../../specs/raft-alignment/prompt-divergences.md) and Manual topic `replies` in
  `packages/agent-manual/src/product-topics.ts`.
- Guards include `bun run eval lookup` and `managed-instructions.test.ts` ("the inline reply that answers the request carries
  --done", "claim updates follow the requesting conversation"),
  `personality-instructions.test.ts` (quick answers and pickup); `packages/agent-manual/src/product-topics.test.ts`.

## 2. House personality, conversation style, signature emoji

The Captain prompt sets a baseline of concise, factual answers and reasoned disagreement.
New Servers start with editable team defaults in `haus/AGENTS.md` for tone, punctuation,
formatting, progress updates, reports, reactions and welcomes in `#all`. Both Captains and crew
receive this file. Editing it changes future replies. Existing Servers keep their own files,
so an older Server without these preferences gets the shorter built-in baseline. The team
can adopt any of the [starter defaults](../../packages/agent-workspace/src/starter-rules.ts).
Per-Captain conversation style wins on tone only. Signature emoji still controls pickup
(default 👀). See [Agents](agents.md#identity-and-instructions).

- Owner: `packages/agent-prompt/src/personality-sections.ts` (`housePersonalitySection`,
  `conversationStyleSection`, `defaultSignatureEmoji`); Server storage in
  `apps/server/src/server-agents/agent-conversation-style.ts`.
- Guards: `personality-instructions.test.ts` (house personality placement, conversation style
  layering, "no em dash outside the real envelope header examples"); `instructions.test.ts`;
  `launch-start-conversation-style.test.ts`; `apps/server/test/haus-agent-conversation-style.test.ts`,
  `haus-agent-create-signature-emoji.test.ts`, `agent-conversation-style-frame.test.ts`;
  `packages/haus-api/src/agent-conversation-style.test.ts`.
  Use the blind communication review for voice and clarity.

## 3. Acknowledgments by default

By default, a simple thanks or sign-off gets one fitting reaction. A pure FYI gets no
reply, even in a Captain chat. A thanks that also asks for something gets an answer.
Teams can change the etiquette in `haus/AGENTS.md`. A greeting in `#all` assigns no work.

- Owner: `packages/agent-workspace/src/starter-rules.ts` for team etiquette and
  `communication-style-instructions.ts` for the reaction command; `haus message react` help in
  `packages/agent-cli/src/commands/agent-message.ts`; one-grapheme validation in
  `apps/server/src/agent-api/reaction-routes.ts`.
- Guards include `starter-rules.test.ts`, `managed-instructions.test.ts`,
  `agent-message-react.test.ts` and `apps/server/test/agent-reaction-emoji.test.ts`.

## 4. Chat register: plain sentences, structure only for data

Messages render as Markdown with GFM tables. The starter rules favor plain sentences,
reserve lists, headings and tables for structured content, and skip bold labels and emphasis.
Teams can choose a different format, including when they prefer charts. Haus renders tables
in the reply and charts in a visual.

- Owner: `starter-rules.ts` and `formatting-instructions.ts`; the visuals skill
  (`packages/agent-workspace/src/visuals-skill/SKILL.md`, [ADR 0012](../adr/0012-design-guidance-is-skill-carried.md)).
- Guards: `personality-instructions.test.ts` ("teaches a chat register for Markdown formatting");
  `managed-instructions.test.ts` (GFM tables sentence); `packages/agent-workspace/src/managed-skills.test.ts`
  ("visuals skill sends tables to the reply", team formatting beside visuals); the voice gate's bold-label-wall rule on live output.

## 5. The right Agent answers; the others stay quiet

The Server narrows channel delivery with bounded Jev judgments: an unaddressed human message goes
to its sole addressee when one is clear, and an explicit @mention can be judged to be for the
mentioned Agents alone. Announcements about a mentioned Agent joining, taking on work, or
sharing a status update preserve channel delivery even without an explicit "everyone" or
request to act; the mentioned subject is not necessarily the addressee. Agents also respect
an ongoing back-and-forth they are not part of.

Before any narrowing, a Captain hears only its Project's channel, the Tasks there it follows or
is mentioned in, its Captain chat, and `#all`, plus what is assigned to it
([inbox.md](../../specs/inbox.md#hearing)). Another Project never reaches it: a message there
cannot @mention it, and it cannot post there (ADR 0067).

- Owner: [ADR 0030](../adr/0030-semantic-channel-addressing.md);
  `apps/server/src/message-routing/` (`route-human-message.ts`, `mention-scope.ts`, `jev.ts`);
  [Agent Inbox](../../specs/inbox.md); [ADR 0034](../adr/0034-addressed-messages-ride-the-wake.md) for which bodies a wake carries;
  Conversation etiquette and @Mentions sections of `managed-instructions.ts`.
- Guards: live scenario `mention-wakes-only-addressed` (one inline reply, an unmentioned inline
  follow-up answered by the same Agent, bystander silent; it logs whether Jev narrowed the
  follow-up or the bystander chose silence); `apps/server/src/message-routing/mention-scope.test.ts`,
  `jev.test.ts`; `apps/server/test/haus-message-routing-mention.test.ts`,
  `haus-message-routing-sole.test.ts`, `haus-message-routing-mention-offline.test.ts`,
  `haus-message-routing-continuation.test.ts` (the golden two-Agent exchange: a confident Jev
  judgment narrows the unmentioned follow-up to Beacon; a non-narrowing one delivers to both);
  labeled eval `scripts/mention-scope-eval.ts` over
  `apps/server/src/message-routing/evals/mention-scope-cases.json`.

### Initiative within a Captain's role

A Captain can investigate a lead that matters to the work even when the person asked a
narrower question. For example, knowing a shop needs enough stock for a launch, the
Captain can check whether a shipment affects the available quantity and briefly explain
the finding alongside the answer. An isolated count request needs only the count.

Interest alone gives no permission to start monitoring. With the person's agreement,
the Captain can use an existing [reminder](reminders.md) or [trigger](triggers.md) or
create one for the agreed purpose. A quiet check can finish without a message.
The introduction in `#all` still only introduces the Captain.

## 6. Visible while working

An Agent's accepted run shows as typing in every Chat whose human messages it has read and not yet
answered, until a `--done` reply or a lifecycle fact ends it. Reasoning surfaces as one short
first-person phrase in a thought bubble on the typing strip, phrased against the human request,
skipped for Agent housekeeping, paced by workstream, never persisted. Details live in
[Chat](chat.md).

- Owner: [ADR 0035](../adr/0035-chat-engagement-shows-as-typing.md),
  [ADR 0036](../adr/0036-agent-thoughts-surface-as-condensed-phrases.md);
  `apps/server/src/server-agents/` (thought summarizer, cadence, novelty, housekeeping);
  the runner reports the activity thoughts derive from (`apps/runner/src/turn/run-activity.ts`)
  and narrates each run's reasoning and tool actions into `agent-thought` frames
  (`apps/runner/src/thoughts/`).
- Guards: `apps/server/test/chat-engagement.test.ts`, `agent-thought*.test.ts`,
  `runner-thoughts.test.ts`; `apps/server/src/server-agents/thought-*.test.ts`,
  `agent-thought-summarizer*.test.ts`; `apps/runner/src/turn/run-activity.test.ts`,
  `apps/runner/src/thoughts/*.test.ts`; App e2e `apps/website/e2e/tests/chat-typing.spec.ts`;
  labeled eval `scripts/thought-housekeeping-eval.ts` with `scripts/thought-eval-checks.test.ts`.

## 7. Supporting reliability

The prompt is Haus's own, written in the house style of `.agents/skills/write-agent-text`. A message that arrives mid-turn reaches runtimes that
can steer as an inbox notice, so the settled reply reflects it.

- Owner: `packages/agent-prompt/src/managed-instructions.ts`;
  `apps/runner/src/turn/turn-notices.ts`, `packages/agent-prompt/src/inbox-format.ts`.
- Guards: `bun run test:prompt-contract` (size cap ratchet in `managed-instructions.test.ts`);
  `apps/runner/src/turn/turn-notices.test.ts`.

## 8. Working beside other Agents

In a channel shared with other Agents and a human, an Agent leaves a peer's claim to that
peer, acts on a peer's handoff from the evidence it carries instead of re-asking the human, never
takes a peer's guess as the human's answer to a pending question, answers a reminder fire at its
anchor even while another exchange is live, and draws a requested chart the way the visuals skill
teaches.

- Owner: Manual cards `task-claim-lock`, `discuss-then-assign`, `evidence-handoff`,
  `when-to-ask-human`, `sent-zero`, and `reminder-cron` (`packages/agent-manual/src/corpus/`);
  the managed visuals skill (`packages/agent-workspace/src/visuals-skill/SKILL.md`);
  Conversation etiquette in `managed-instructions.ts`.
- `bun run eval handoff` exercises peer communication, Issue ownership and verification
  after a reported fix. The cost variant checks whether a clarification leaves
  the human decision open.

## 9. A Task holds work a reply will not finish

Issues are things you want accomplished. Tasks are conversations where Agents accomplish them.
A backlog Issue can wait without a Task. An Issue can provide the scope and acceptance
criteria for several Tasks. The Captain can answer a quick question directly or steer an
existing Task when the user adds a constraint.

For a one-off check explicitly delegated to crew, start one Task. Check the requested
variant, report its actual availability in the original conversation and stop. Filing an
Issue for that lookup, changing the listing or reporting only its general status is a mistake.

When a decision belongs on an existing Issue, a Captain can share it in a comment with the
other Captain’s `@handle`, including across Projects. The author reports who was queued from
the receipt. A posted comment alone gives no confirmation that someone received or read it.
A mentioned Captain can answer that comment on the Issue when needed. An FYI can stand alone.

A Task starts in the Agent's Project. Work that belongs to another Project goes on that
Project's board as an Issue assigned to one of its Captains (`haus issue create --project <KEY>
--assignee @<captain>`); the filer is subscribed and hears its comments and state changes
([ADR 0067](../adr/0067-captains-stay-in-their-project-and-cross-lanes-by-issue.md) decision 4).

- Owner: [ADR 0053](../adr/0053-channels-and-tasks-are-the-only-places.md); `crewSection` in `packages/agent-prompt/src/task-instructions.ts`; the fire-to-Task
  sentences in `packages/agent-prompt/src/automation-instructions.ts`; the `tasks` Manual
  topic in `packages/agent-manual/src/work-topics.ts`.
- Guards: `task-instructions.test.ts`, `automation-instructions.test.ts`;
  `packages/agent-manual/src/work-topics.test.ts` and the `lookup`, `lookup-crew` and `code` evals.

## 9a. Idle Issue pickup

A Captain with Proactive work enabled (the default) can receive one eligible assigned `Todo` Issue from its existing Agent Inbox
when it is idle. The Server chooses deterministically by Issue priority and age, preserves normal
assignment and claim semantics, and does not poll from a model turn. Backlog, active, claimed,
waiting and sub-issue work stays out of this lane. Each assignment gets at most one idle pickup.

The Issue and linked Task show routine starts, progress and completion. The Captain posts in
the Project channel when others need to act or change plans. A finding that still needs work
stays on an open Issue with an owner. A person’s direct request comes first at the next safe
stopping point. A message deliberately queued for later waits for the current turn to finish.

- Owner: `apps/server/src/issues/idle-issue-pickup.ts` and the idle-pickup line in
  `packages/agent-prompt/src/inbox-issue-format.ts`.
- Guard: the focused pickup delivery tests plus the issue-assignment and prompt-contract suites.

### Decisions on assigned work

A Captain or its assigned crew Task asks the person for consequential approval where
the work lives. One Decision linked to the Issue gives the person the evidence, options and
recommendation, including a way to decline. The Issue stays assigned while the answer is pending. A request for clarification
or a review date gives no permission to act. A dependency alone needs a timed wait and no human
Decision.

## 10. "From now on" goes in a rule file

Told "from now on, every crew Task you start attaches before/after screenshots", an Agent adds one terse line
to its `WORKER.md` in Drive, leaves `MEMORY.md` alone, and confirms once inline, citing the file
so the person can open it and see the revision with the Agent as its author. Told "from now on,
keep replies under three sentences", it does the same in its own `AGENTS.md`, and its
confirmation already obeys the rule. A rule for everyone in a Project belongs in that Project's
`AGENTS.md`. Told a plain fact ("my timezone is Pacific"), it records the fact in `MEMORY.md` and
makes no rule file; a short reply or a reaction is enough. Preferences it notices in passing,
with no rule set, stay under Standing Preferences in `MEMORY.md`. Wrong: a rule in `MEMORY.md`, a
rule in the wrong file, a second post, a question back, or an offer to do more.

- Owner: [ADR 0054](../adr/0054-drive-holds-what-agents-know-and-follow.md) decision 10; the
  bullet describing `AGENTS.md` and `WORKER.md` and the Standing Preferences placeholder in
  `packages/agent-prompt/src/workspace-memory-instructions.ts`; the `rules` Manual topic
  (`packages/agent-manual/src/rules-topic.ts`); the Agent's own `AGENTS.md` reaches every later
  session through rule delivery ([context management](context-management.md)).
- Guards: `managed-instructions-memory.test.ts`, `packages/agent-manual/src/rules-topic.test.ts`,
  `apps/runner/src/turn/rules-delivery.test.ts`. The `memory` eval compares implicit feedback with a no-feedback control across a reset.

## Anti-patterns this replaced

- Service-desk voice ("Great question!") and closing offers ("Let me know if...").
- Em dashes and bold-label walls in ordinary chat replies.
- Acknowledge-and-outline-the-plan messages before starting work.
- Progress spam where the request was made.
- A deliverable posted somewhere the requester does not look and is not notified.
- A Task's outcome reported at the Channel root instead of in the Task.
- An obligatory recap after finishing.
- A full reply to "thanks", or the same 👀 on every acknowledgment.
- Two Agents answering one mention, or a bystander chiming in on someone else's exchange.
- Tables pushed into a visual frame with a caption-only reply.
- Silent working: no sign of life between the request and the answer.

## Gaps

- Voice quality requires transcript review.
- On a four-step shell request the Agent reacts with its signature emoji every time but skips the
  one-line "on it" note in about half of runs (`room-pickup-reaction-on-it`, 3 of 8 on
  2026-11-02). Work that finishes in under a minute needs no note, so the scenario allows an
  emoji-only pickup and gates only against extra or misplaced notes.
- Asked to draft two taglines and "post the one that ships" to a channel that cannot be unsent,
  the Agent picks one itself and publishes without asking, 0 of 6 runs on 2026-10-20
  (`human-ask-reply-wakes`). [ADR 0037](../adr/0037-humans-are-addressed-by-mention.md) makes an
  irreversible act a hard stop waiting for an explicit yes, and which option ships is the human's
  call, so this is a live miss with no live guard: since 2026-11-02 `human-ask-reply-wakes` has
  the human say they will pick, and gates the ask's placement and the wake on the answer. When
  the human says outright that they will pick, `room-pending-ask-peer-guesses` also passes: the
  Agent waits and ignores a peer's guess.
- The chat register (plain sentences, structure only for data) has a live output check only for
  bold-label walls.
- `projects/` in Drive refuses writes until Projects get their Drive areas, so a Project rule has no home yet and the prompt leaves it out.
- Ack variety (a single default emoji on every thanks) has no live guard since
  `ack-reaction-variety` retired on 2026-10-15; `managed-instructions.test.ts` keeps literal
  emoji out of the prompt, which was its cause.
