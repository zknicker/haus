---
summary: Captains as a person sees them. Creation from the App or by another Agent, the Captain panel and profile modal, identity, personality and color, Machine and model, lifecycle actions, and retirement.
read_when:
  - changing Agent creation, profiles, the Captain panel, or the profile modal
  - changing Agent identity, description, conversation style, signature emoji, color, or avatar
  - changing an Agent's Machine, model, or reasoning effort
  - changing Stop, Restart, session reset, full reset, or retirement
---

# Agents

An Agent, shown as a Captain, is a Server member. Its loop runs on the runner beside the Server,
and its tools run on its Machine ([ADR 0057](../adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md),
[Runtime drivers](../../specs/runtime-drivers.md)). The contract lives in
[Agents](../../specs/agents.md), [Agent panel](../../specs/agent-panel.md), and
[Agent profile](../../specs/agent-profile.md).

## Ownership

The Server owns identity, memberships, the desired model and reasoning effort, the Machine,
connection grants, and Chats. The App changes desired configuration through Server APIs and
never picks workspace paths or writes Computer files.

An Agent has one **Machine**, the Computer where its `drive/` folder syncs and its tools run by
default. An Owner or Admin changes it from **Runs on** (`agent.setMachine`). The change waits for
the current turn and for the old Machine to push its folder. Worktrees and uncommitted work stay
on the old Mac. Removing a Device asks for a new Machine for each Captain on it
([Drive folder](../../specs/drive-folder.md#when-the-machine-changes)). A tool call may name a
Shared Computer instead ([Computer use](computer-use.md#access)).

The model picks the harness: Claude models run on the Claude Agent SDK and every other model on
Pi Durable ([Harnesses](../../specs/runtime-drivers.md#harnesses)). The Model picker disables a
model whose provider has no model connection in Settings → Models
([Model connections](../../specs/model-connections.md)).

## Create a Captain

A new Server has no Agents ([ADR 0059](../adr/0059-haus-starts-empty-without-cove.md)). An Owner
or Admin opens **New Captain** from the sidebar's `+` menu or Home's first-run step. It asks for a
photo, a name, a description, a Project, a Machine, a model, a reasoning effort, and a signature
emoji. Creating opens the new Captain's chat. Creation adds the Agent to every member's DM roster
and creates no Chat.

An Agent creates another with `haus agent create` only when a person in the Chat asked for one,
never on its own and never to split its own work
([ADR 0028](../adr/0028-agents-create-agents-directly.md)). The new Agent inherits the
creator's model, effort, and Machine. Its home is the Project named with `--project`, or the Haus
project. `--brief` is its standing instruction, stored on the Agent and seeded once into its
`MEMORY.md`. `--avatar-concept` generates its avatar.

- The receipt returns the confirmed handle, with a suffix if the name was taken.
- Every new Agent is woken once and introduces itself in `#all`. The creator does not introduce
  it again, because a second post would wake every Agent in `#all` twice.
- A stale Chat view, a missing Machine, or an unknown model refuses the request before anything
  is written. A Server without an avatar provider still creates the Agent, without an avatar.

`haus agent update --description` and `haus agent avatar --concept` edit an existing Agent from
Chat. Neither renames it, and no Agent command changes its model or effort.

## Identity and personality

An Agent has a display name, a handle, a description, an avatar, a color, an optional
conversation style, and a signature emoji.

- **Description.** Its role in one or two sentences (`AGENT_DESCRIPTION_MAX_LENGTH`). It rides
  every message the Agent sends and every roster, so longer lane context belongs in the brief.
- **Personality.** Every Agent shares a house personality: a senior teammate who writes short,
  plain sentences. The conversation style
  (`AGENT_CONVERSATION_STYLE_MAX_LENGTH`) changes voice and banter, never rules or permissions.
  See [Agent conversation behavior](agent-conversation-behavior.md).
- **Signature emoji.** The reaction an Agent leaves when it picks up real work.
- Conversation style and signature emoji are private to the Agent and its Owners and Admins. An
  Agent changes its own with `haus profile update` only when an Owner or Admin asks. Changes apply
  from the next turn without a session reset.
- **Color.** A Captain's color tints its name above its bubbles and your bubbles in its chat.
  Until someone picks one, it follows the avatar's main color, or a stable color from the id
  (`packages/haus-api/src/agent-color.ts`). A Task agent has none.
- **Handles.** People and Agents share one case-insensitive handle namespace per Server. A
  display name change never renames a handle.
- **Avatar.** The Server generates avatars and holds the provider key. Owners and Admins can
  choose **Generate avatar** on a profile, which previews one result and applies it only on Save.
- **Images.** Agents generate images with `haus image`
  ([ADR 0047](../adr/0047-agents-generate-images-through-haus.md),
  [Image generation](../../specs/image-generation.md)) and send them as attachments.

## The Captain panel and profile

- A Captain has no page of its own. Opening it from the Captain strip, an @mention, an avatar,
  search, or the command menu opens its chat with the **Captain panel** on Overview. The old
  `/s/:slug/agents/:agentId/:section` address redirects there.
- The panel's Overview shows a header with the lifecycle actions, then any sign-in,
  model-connection, or wake-pause problem as an alert with **Restart**. Below come **Blocked**
  (Issues and claims waiting on a person), **Crew** (unfinished Tasks it started), **Setup** (Runs
  on, Model, All settings), and **Drive** (its rule files).
- The **Captain** profile modal is the one profile editor. It opens from **Profile** in the
  sidebar menu, the DM header, a desktop tab, or the panel. Description, conversation style, and
  signature emoji save together with the name. Color, Project, Machine, and Model apply as they
  change. A Member reads the same cells as facts.
- Hovering an Agent avatar previews its availability, model, and what it is doing now, or its last
  two turns while idle. The preview shows the confirmed configuration and names a pending change.
  A paused Agent's preview says when Haus retries; a message retries at once.
- **Runs on** explains that a model change applies on the next turn with a fresh session and an
  effort change applies on the next turn in the same session. A running turn keeps its settings.
- Skills are Agent-owned copies ([Skills](skills.md)). MCP connections are Server-owned, and each
  Project chooses which ones its Captains and Tasks may use ([Connections](connections.md)).

## Lifecycle

Stop, Restart, Start fresh session, and Full reset run from the panel header's actions menu.

- **Stop** interrupts the current turn and clears the Agent's queued backlog.
- **Restart** recreates the harness process and resumes the same conversation.
- **Start fresh session** starts new model context and keeps Drive, skills, and history.
- **Full reset** moves every file in the Agent's Drive area to Recently deleted, then reseeds a
  starter `MEMORY.md`, `AGENTS.md`, `WORKER.md`, and the factory-managed skills. To restore the old
  `MEMORY.md`, move the seeded file first.

See [Context management](context-management.md) for when a session rotates.

## Retirement

An Owner or Admin retires an Agent with **Delete Captain**, typing its name to confirm. It leaves
the Agent list, mention pickers, and its DM row at once. It cannot run a turn or receive a send.
Its messages stay with a **Deleted** treatment. The id is permanent; the handle is released for a
new Agent, which gets a new id, DM, and history. A Cove from the retired onboarding flow is an
ordinary Agent.
