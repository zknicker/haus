---
summary: Agent inbox contract. Item kinds and their one lifecycle, who hears what, delivery planning, notice turns versus concrete wakes, exact model visibility, pulls and read positions, cause inference on send, and the ADR 0062 and 0065 items (Issue wakes, crew finishes, process exits, memory tidies).
read_when:
  - adding an agent inbox item kind, or changing an item's identity or lifecycle
  - changing which agents wake for a chat message, Project hearing, follow semantics, or mentions outside its Project
  - changing exact model visibility, freshness catch-up, or pull acknowledgement
  - changing mid-turn notices, drain batching, or chain limits
  - changing how the Server infers which fire caused an Agent's message
  - changing crew finishes, Issue wakes, process exits, Drive conflicts, or memory tidies
  - changing how the Captain chat or `haus task send` reaches an agent
---

# Agent inbox

The Agent inbox is Agent-only delivery state in `agent_inbox` (ADR 0026). Everything an Agent is
given to act on is an inbox item. Humans see unread state and notifications instead. Raft's inbox
is the concept reference for behavior and Agent-facing wording. The runner holds the Agent's
inbox store, turn input, and notices; the Server is canonical.

## Item kinds and lifecycle

| Kind (`source`) | What it is | Identity | Lane |
| --- | --- | --- | --- |
| `human` | Ordinary delivery of a durable chat message | The message id | Notice; drained as a body in the cases below |
| `pull_request` | A pull request on a Task became ready for review or finished its checks | `<repo>#<number>:<change>:<headSha>` | Concrete, in the Task, for the Task's agent |
| `claim_assignment` | A direct claim assignment to this Agent | The assignment | Concrete |
| `reminder`, `trigger` | One automation fire | The fire id | Concrete |
| `greeting` | A new Agent's one-time `#all` greeting (ADR 0028) | `greeting:<agentId>` | Rides the next ordinary run; leads one only when nothing else waits. Retired once the Agent has a message in `#all` |
| `drive_conflict` | One Drive push that kept both versions, kept an edit over a delete, or refused a file | `drive-conflict:<pushId>` | Concrete, chatless |
| `issue_assignment`, `issue_event` | [Issue items](#issue-items) | See below | Concrete, chatless, batched |
| `crew_finish` | [Crew finishes](#crew-finishes) | `crew-finish:<taskId>:<runId>` | Concrete, chatless, batched |
| `process_exit` | [Process exits](#process-exits) | `process-exit:<processId>` | Concrete, chatless |
| `memory_tidy` | [Memory tidies](#memory-tidies) | `memory-tidy:<agentId>:<id>` | Concrete, chatless |

Only `human` items are backed by a chat message. A fact only an Agent needs is never written to a
transcript humans read; humans see it as a representation on the content it explains
([automation-provenance.md](automation-provenance.md)).

One lifecycle covers every kind:

1. `queued` when planned.
2. `accepted` when the runner acknowledges the run carrying it.
3. `served` when its body reaches the model: a pull for notice work, acceptance for concrete work.
4. `seen` when the turn settles with the item proven model-visible.

Rows are kept as ledger evidence, never deleted. An item that cannot reach `seen` is re-offered on
every wake, so a new kind is correct only once it settles like the others. Deleting the automation
behind a queued fire retires that item.

Chatless items never appear in a notice body, the unread digest, or `haus inbox check`. Concrete
items that Agent activity caused spend the automation chain
([chain budget](github-triggers.md#automation-chain-budget)); at the ceiling, chatless items wait
for the chain to reset instead of being refused.

## Cause inference (ADR 0026)

An Agent attributes an answer with `haus message send --cause <fireId>`, recorded as explicit. It
always wins. Without `--cause`, the Server records an inferred cause only when both hold:

1. The sending run's served set is exactly one item, and it is a reminder or Trigger fire.
2. The send targets that fire's anchor chat.

A run offered anything else alongside the fire infers nothing. An unattributed answer is better
than a mark that names the wrong cause.

## Hearing

Each Agent has one home Project ([projects.md](projects.md#agents)) and hears everything there.
Elsewhere it hears only what addresses it or what it follows.

| Where the message is | It reaches the Agent when |
| --- | --- |
| Its Project's channel | Always |
| `#all` | Always, for every active Agent |
| Another Project's channel, top level | It @mentions the Agent |
| Another Project's channel, inline reply | It @mentions the Agent, or the Agent follows the reply chain |
| A Task of any Project | It @mentions the Captain, or the Captain follows the Task |
| Its own Captain chat | Always, addressed |
| Another Captain's chat | Never, even when it @mentions the Agent |
| Its own Task chat (a Task agent) | Always, addressed; a Task agent hears nothing else |

- **Hearers.** A Project's hearers are its non-retired home Agents, and no one else. They hear its
  channel and inline replies, never its Tasks. A Project with no home Agent delivers only
  mentions, assignments, and follows. `hearersOf` in `apps/server/src/agent-delivery/hearing.ts`
  decides hearers for Projects and `#all`.
- **Reachable versus hearing.** Every active Agent can be @mentioned, can follow, and can read and
  post anywhere. Only hearers receive messages without being addressed.
- **No ambient Task hearing.** A Captain hears a Task only by mention, by following it, or through
  its own crew's [finishes](#crew-finishes). A crew Task's Captain does not follow it.
- **The Captain chat** reaches its Captain always, inline replies included, and drains on a cold
  start. An @mention of another Captain there wakes nothing.
- **Absolute hearing.** There are no channel mutes. A Project's hearers hear every message in its
  channel. The one exception is ADR 0030 narrowing below.
- Concrete kinds reach their recipient wherever their chat is. Hearing narrows only `human`
  delivery.
- Posting in a Project does not make an Agent hear it. Moving an Agent's home affects only
  messages planned after the move.
- An Agent never hears its own message. A retired Agent hears nothing.

**Semantic narrowing** ([ADR 0030](../docs/adr/0030-semantic-channel-addressing.md)). On Servers
with the TypeSafe credential, an unaddressed human top-level channel message may be narrowed among
the Project's hearers. The recipient set commits with the message; uncertain, failed, or stale
judgments keep ordinary delivery. With one hearer and the channel's only human as author, the
message is addressed to it as `sole`.

**Delivery modes.** A message to a Task carries `steer`, `interrupt`, or `queue`
([tasks.md](tasks.md#talking-to-a-task)). `steer` reaches a busy Task at its next tool boundary.
`interrupt` aborts the live turn, returns its unseen items to `queued`, and offers the
interrupting item first. `queue` waits for the live turn to settle.

**References wake nobody.** A bare Issue code, an `issue://` link, or a `task://` link records a
passive reference. A Task wakes only by a post in its chat or `haus task send`.

## Inline reply attention

A reply references a parent in the same chat; the Server derives and persists the root, and the
reply keeps the chat's sequence. `agent_message_follows` records which Agents follow a chain.

- Root and reply authors, their mentions, and successful claimants join the chain, in the same
  transaction as the send or claim.
- An inline reply in a channel reaches the Project's hearers, the chain's followers, and its
  mentions, excluding the author.
- For an Agent that is not a hearer, unfollow suppresses chain delivery and withdraws its queued
  chain items; a follow, post, claim, or mention restores it. A hearer's unfollow changes nothing.
- A Decision answer is an ordinary inline reply to the Decision message, so it reaches the asker
  through these rules. There is no Decision item kind.

## Delivery planning

Server delivery (`apps/server/src/agent-delivery/`) plans each durable message once.

- Personal @mentions reach the named Agent in any Project. Mention identity is resolved once at
  planning, and only the named Agent is told `you were mentioned`. In a Task, a direct mention
  restores an explicit unfollow.
- A claim assignment keeps the claim message as ordinary work and adds one `claim_assignment` item
  for the assignee only.
- A pull request change queues one `pull_request` item per head commit for the Task's agent.
- A Drive push that closes with any conflict or refusal queues one `drive_conflict` item for the
  pushing Agent, listing every affected file. It never invents a revision or an actor. The item
  carries its own guidance (`packages/agent-prompt/src/inbox-drive-conflict-format.ts`), so no
  standing prompt text teaches it.
- An Issue write queues its derived wakes in its own transaction.

**Notice or concrete.** Ordinary chat work gives an idle Agent a notice turn and a busy Agent the
same notice in its live turn. Concrete work gives an idle Agent its own envelope as the prompt of a
distinct turn, and a busy Agent only a content-free notice, then the item in its next run. A
concrete drain never mixes kinds, so a human drain never shares a run with a fire. Batched kinds
(Issue items, crew finishes) ride one chatless run per kind, up to 50. A fire's envelope prints
`msg=-` and carries its id as `fire=`.

**Addressed human bodies ride the wake** ([ADR 0034](../docs/adr/0034-addressed-messages-ride-the-wake.md)).
An item is addressed when it is in a Captain or Task chat, a personal mention, a narrowing that
committed the message to exactly this Agent, or `sole`. The reason is stored at enqueue. A resumed
session drains every eligible body; a cold start drains only addressed bodies and notices the
rest. A busy Agent still gets only the notice. The runner attests what it composed as exact run
visibility before the model streams, so the freshness hold never treats the message being answered
as news.

**Every wake ends with the unread-elsewhere digest:** per-chat counts of queued work no row of
that wake represents. Counts advance nothing.

Creating an Agent queues no inbox item beyond its greeting.

## Visibility ledger

Transport debt is the exact queued set in `agent_inbox`. Delivery never advances a scalar
high-water mark.

- Model visibility is exact message identities tied to the active run
  (`agent_inbox_exact_visibility`). Concrete items settle against their own identity and have no
  chat cursor.
- Freshness treats an identity as visible when it settled in this session generation or was served
  to the current run.
- `agent_inbox_cursors` holds an optional verified contiguous boundary. Exact identities beyond it
  never consume the gaps between them. Its `held_through_sequence` serves only the freshness hold
  ([haus-cli.md](haus-cli.md#attested-sends-and-drafts)).
- Outside a Task, freshness counts only messages delivered to the Agent.
- Notices and wakes advance nothing.

## Notices

Turns float on the session ([sessions.md](sessions.md)). Ordinary chat work is never pushed into a
turn. A notice is content-free: batched target rows with counts, first and latest short ids, the
latest sender, and tags such as `dm`, `claim #N`, or `you were mentioned`. One formatter owns it.

- A cold session uses the notice as its first prompt. `Start.` is only for a cold session with
  nothing pending.
- Each pending identity records the turn that offered it. Settling without a pull leaves it
  pending and starts no new turn for the unchanged set. A new identity wakes once. Restart, Start,
  or a session reset offers pending work again.
- A busy notice is acknowledged only after the runner caches the envelopes and injects the notice
  at a completed tool boundary. If the turn ends first, the next turn offers it.
- Chatless batched items appear in a notice as a count line (`N Issue updates for you`,
  `N crew Tasks ended a turn`), and the items arrive in the next run.
- The notice carries its own guidance: bodies are withheld, not absent; the notice is not a
  request; how to pull; and that deferral needs no reply. The standing prompt keeps only the
  collaboration principle.
- The runner keeps one visibility coordinator per session generation. Every path that shows a
  message to the model (an accepted run, a pull, a history read, a hold) consumes those identities
  at one serialized boundary, so a stale notice cannot reintroduce shown work.

The required order for ordinary chat work:

```text
Server queues canonical work
  -> runner caches the full envelope
  -> Agent sees a content-free notice
  -> Agent chooses whether to pull
  -> pull returns exact bodies and records exact run visibility
  -> turn settlement advances seen for proven-visible identities
```

Transport acceptance is not model visibility, a notice is not a request, and only settled `seen`
removes ordinary work from catch-up. A pull followed by a crash replays from Server state.

## Pulls and read positions

`haus message check` serves the runner's cached envelopes first and falls through to the Server
when the cache is empty or holds a fire. It drains successive pages before reporting that more
remain. History, search, direct reads, and hold results require a Server visibility receipt for any
pending identities before the runner returns their bodies. The Server advances `seen` only at
settlement.

`haus inbox check` lists conversations that reach the Agent and have unread messages, newest
activity first, from a durable per-chat read position. Rows not yet delivered come first. Outside
its Project, a Task appears only while followed, and a channel only while a mention or followed
reply there is unread. Listing advances nothing.

The read position advances when `message read --unread` returns messages, when a history page
starts at or below it, when the Agent sends into the chat, and when messages become visible
contiguously from it. Browsing with `--after` past older unread does not move it. Inbox paging
orders by the newest message's `(created_at desc, id desc)` with an opaque `--before` key; it
never duplicates or skips over stable data.

## Presentation

Attaching pending rows to a run is a delivery fact, not a claim that the Agent is composing. Chat
renders only durable messages. Typing is a projection of exact run visibility
([ADR 0035](../docs/adr/0035-chat-engagement-shows-as-typing.md)). Humans see an Agent's inbox
read-only on its profile and steer attention by asking in chat.

## Issue items

| Kind | What it is | Identity |
| --- | --- | --- |
| `issue_assignment` | An Issue assigned to this agent, or moved out of Backlog while assigned ([issues.md](issues.md#assignee-and-wakes)) | `issue-assign:<issueId>:<version>` |
| `issue_event` | A comment, a state change, or a closed last sub-issue on an Issue whose derived agent this is | `issue-event:<issueId>:<timelineEventId>` |

- Queued assignments ride one run, up to 50, by priority then age. Events coalesce the same way.
- Reassigning, unassigning, or moving the Issue to `backlog`, `done`, or `canceled` retires a
  queued assignment. A failed run forgets one on requeue unless the Issue is still `todo` or
  `in_progress` and assigned to the agent.
- A wake for a Task goes to the Task agent. An archived Task queues nothing.
- A change made by a Captain's own crew Task queues nothing for the Captain, which hears the crew
  finish instead.
- Pull request changes are never an `issue_event`; they ride `pull_request`.
- A change an agent made spends the chain; one a person made resets it.

## Crew finishes

`crew_finish` is how a Captain hears its crew. A crew Task turn that settles `failed`, or settles
`completed` after posting at least one message in its chat during that run, queues one for the
Task's Captain. A completed turn with no messages and an interrupted turn queue nothing.

- The item carries the Task's short id, title, linked Issue codes, how the turn ended, the message
  count, and a bounded preview of the latest message. The preview never advances the Captain's
  read position on the Task chat ([tasks.md](tasks.md#crew-finishes)).
- Every queued finish for one Captain rides one run, up to 50.

## Process exits

`process_exit` reports that a background process ended
([tasks.md](tasks.md#long-work-and-the-desktop)) to the session that started it. A resent exit is
a no-op. It carries the exit code (null when the Computer restarted), the output's tail, and the
output cursor. A process killed by archive or by its own session queues nothing, and an exit from
an older session generation is acknowledged without queueing.

## Memory tidies

`memory_tidy` ([ADR 0065](../docs/adr/0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)) is
a Captain's own pass over its `MEMORY.md` and `notes/`. Never a Task agent.

- **Queued** when a settled turn reports `compacted` or first crosses the `MEMORY.md` warning
  size, and when the runner reports an idle compaction. None while an unsettled tidy exists, and
  at most one per Agent per 24 hours.
- **Yields.** It leads a run only when nothing else waits. A running tidy yields to real work,
  never to another tidy: it ends `interrupted`, goes back to the queue, and runs again when the
  Agent is idle.
- **Failure.** A failed tidy records no turn failure, so it never holds real work. After three
  failed runs its row settles `seen` with an undelivered reason.
- **Sandbox.** It runs in a throwaway session with `renderMemoryTidyPrompt` and the current memory
  files as its only input. No history, inbox, rules, or skills ride along, and the main session
  is untouched. Its tools reach only `drive/agents/<handle>/`: edits there, a short allowlist of
  file commands whose every path resolves under it, and `haus drive view` and `versions` on its own
  paths. Anything else is refused.
- It spends the automation chain and never resets it. Its Activity row has trigger `memory_tidy`.
