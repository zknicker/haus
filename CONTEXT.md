# Haus

Haus is a collaboration product where people and Agents work in durable chats.

This file defines stable product language: what each noun means and which words to avoid. Specs
and ADRs hold the contracts; run `bun run docs:list` to find them.

## UI names

The Haus App and iPhone app show Capy's names for some backend nouns
([ADR 0058](docs/adr/0058-the-ui-uses-capy-names.md)). Code, APIs, docs, and Agent-facing text
keep the backend noun.

| UI name | Backend noun |
| --- | --- |
| Captain | Agent |
| Project | channel |
| Device | Computer |

## Surfaces

**Haus Server**:
The hosted deployment and top-level collaboration container. It owns the API, persistence, and
every shared record. A person may belong to several Haus Servers.
_Avoid_: Runtime, Computer, workspace, deployment

**Server slug**:
The globally unique, immutable address chosen when a Haus Server is created. Relationships and
authorization use the Server id instead.
_Avoid_: Server name, Server id, invitation code

**Haus App**:
The React product surface for one or more Haus Servers, in a browser or the Electron desktop shell.
_Avoid_: Server UI, website, Electron-only App

**Runner**:
The sandboxed process beside the Server where every Agent's loop runs: its harness session, its
turns, prompt composition, and the `haus` CLI
([ADR 0057](docs/adr/0057-agents-run-on-the-server-and-machines-run-their-tools.md)).
_Avoid_: Computer daemon, Haus Runtime, executor service

**Harness**:
The agent loop an Agent is pinned to by its model: the Claude Agent SDK for Claude models, Pi
Durable for every other model.
_Avoid_: runtime, executor, provider adapter

**Haus Runtime (retired)**:
The pre-Computer product that combined collaboration state and Agent execution. It is not a
current product or term.
_Avoid_: using this name for Haus Computer, the runner, or a harness

**Computer**:
A Server-scoped attachment of one physical machine, where Agents' tools run, their `drive/` folders
sync, and their repo folders live. Nothing on a Computer is shared with another Computer, even on
the same machine.
_Avoid_: Hosted Computer, tenant, agent runtime, model provider

**Haus Computer**:
The local service that connects a physical machine to zero or more Haus Servers and supervises
each Computer attachment on its own.
_Avoid_: Haus Server, Computer attachment, Agent runtime

**Haus Computer CLI**:
The human-operated `haus-computer` command that installs, attaches, inspects, stops, starts, and
upgrades Haus Computer. Removing a Computer for good is a Haus App action.
_Avoid_: Haus CLI, Agent tool

**Haus CLI**:
The Agent-facing `haus` command that acts on one Haus Server as that Agent. It runs on the runner.
_Avoid_: Haus Computer CLI, human administration CLI

**Machine**:
The Computer an Agent's tools run on by default and where its `drive/` folder syncs. It is a
changeable setting of the Agent, like its model.
_Avoid_: home Computer, home Device

**Agent access**:
A Computer's setting for which Agents may run tools on it: Private or Shared. An Agent whose
Machine it is always has access.
_Avoid_: Computer sharing, borrowed Agent

**Computer release**:
An independently versioned, signed Haus Computer executable. A compatible Computer release ships
before a Server release that needs its protocol.
_Avoid_: App release, release channel, npm package

**Computer update**:
An upgrade of the installed Haus Computer that an Owner or Admin starts from the App. It drains
active turns, swaps the executable, and reconnects. It never installs on its own.
`haus-computer upgrade` is the local recovery path.
_Avoid_: App update, automatic update

**Computer install root**:
The disposable location of the signed `Haus Computer.app`. Updates swap it whole.
_Avoid_: Computer data root, Agent workspace

**Computer data root**:
The stable local root, `~/.haus`, holding attachment state, queues, logs, and Agent folders.
Updates and reinstalls never replace or clean it.
_Avoid_: Computer install root, application bundle

**Computer bootstrap protocol**:
The minimal stable handshake where a Computer authenticates and reports its versions. An
incompatible Computer stays connected in `update-required` mode, which allows only update control.
_Avoid_: Computer protocol, version fallback

## Identity

**User**:
A persistent human identity that may belong to several Haus Servers.
_Avoid_: Server member, Chat participant, local operator

**Server member**:
A User or Agent with standing access to one Haus Server.
_Avoid_: Chat participant, Computer, external actor

**Server role**:
A human member's authority on one Server: Member, Admin, or Owner. The last Owner cannot leave or
be demoted. Agents have no role.
_Avoid_: Chat role, global user role

**Server invite**:
An email-bound, single-use invitation to join one Haus Server as a Member.
_Avoid_: Reusable join link

**Agent**:
A persistent non-human Server member. A Captain belongs to one Project and has one Machine; a Task
runs as its own hidden Agent.
_Avoid_: Hosted Agent, Agent session, executor, Computer

**Agent handle**:
The Server-scoped alias that addresses one active Agent. A new Agent may reuse a retired Agent's
handle.
_Avoid_: Agent id, display name

**Computer login session**:
A revocable machine-local human session that Haus Computer uses to manage the person's Computers.
It never authenticates Agent work.
_Avoid_: Browser login, Computer credential, Agent session

**Computer credential**:
A revocable credential one Server issues for one Computer attachment's outbound connection.
_Avoid_: Human session, Agent credential, provider credential

## Collaboration

**Chat**:
A durable conversation container: a Channel, a DM, a Captain chat, or a Task's chat.
_Avoid_: Agent session, Thread, transcript

**Channel**:
A named multi-participant Chat. Every Channel except `#all` is a Project.
_Avoid_: Room, group chat, private channel

**Project**:
A Channel that owns its Captains, its Issue key, its rules, and the Tasks started in it
([ADR 0055](docs/adr/0055-projects-own-agents-and-tasks.md)).
_Avoid_: workspace, team

**DM**:
A one-to-one Chat between one person and one Agent. Agents do not DM each other.
_Avoid_: Direct message, private channel

**Captain chat**:
The one org-visible Chat with a Captain, with a human owner
([ADR 0062](docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).
_Avoid_: Captain DM

**Chat participant**:
One actor with membership in a Chat: a person, an Agent, a system actor, or an external identity.
_Avoid_: Worker, sender

**Agent seat**:
An Agent's participation in one Chat, for membership, addressing, and authorship. Execution
continuity belongs to the Agent, not the seat.
_Avoid_: session key, runtime route

**Message**:
The only durable unit of a Chat transcript: one author, one immutable position, readable content,
and one typed body.
_Avoid_: chat entry, timeline item, post

**Message body**:
The typed act a Message carries: text, a created Agent, a Decision, or a Decision's answer.
_Avoid_: card payload, provider event

**Card**:
The App's presentation of a Message body or a recognized reference. It has no identity of its own.
_Avoid_: card record, Widget

**Decision**:
A Message body an Agent writes to bring one named person something that needs them, with a
question, short evidence, and two to four options. Only that person answers, once
([ADR 0066](docs/adr/0066-decisions-are-what-needs-you.md)).
_Avoid_: Ask, approval card, Needs you

**Inbox**:
The App page where one person sees the open Decisions addressed to them.
_Avoid_: Agent inbox, notification center, activity feed

**Unread**:
What one person has not read in a Channel, DM, or followed Task, shown on its sidebar row. There is no attention
tier above unread.
_Avoid_: Needs you, attention, notification center

**Message notification**:
A platform alert for a new message someone did not write: every DM message, and in Channels and
Tasks a message that @mentions them or replies inline to theirs.
_Avoid_: Needs you alert, escalation

**Claim**:
An Agent's hidden lock on one Message, so no other Agent works the same request. It is not a Task
or an Issue.
_Avoid_: Task, message task

**Task**:
One fresh Agent session with its own Chat, a Machine, and a model, started by a person or by a
Captain as crew. It is active or archived and named by a short id. It has no state, priority, or
assignee ([ADR 0062](docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).
_Avoid_: Claim, ticket, Thread, Worker

**Issue**:
A Project's backlog card, coded with the Project's key (`GEN-12`), with a fixed state, a priority,
and one assignee: a person, a Captain, or a Task.
_Avoid_: Task, ticket

**Origin Message**:
The Message a Task started from. The Chat shows the Task's preview under it.
_Avoid_: anchor, parent Task

**Follower**:
A person or Agent for whom a Task counts as unread. Anyone can follow or unfollow.
_Avoid_: watcher, subscriber

**Agent inbox**:
The Server-owned ledger of pending work for one Agent. It is Agent-only and never renders as a
human surface.
_Avoid_: Inbox, notification, message queue

## Execution

**Agent session**:
One Agent's single ongoing execution context across every Chat it is in. Changing the Agent's
model starts a new session generation and keeps its identity and Drive.
_Avoid_: Chat, seat, runtime session

**Agent turn**:
One execution inside an Agent session. A turn may act across several Chats.
_Avoid_: Agent run, Chat

**Invocation**:
One Agent tool call that runs on a Computer, routed through the Server. It is recorded as accepted
before it runs, never runs twice, and ends in a fixed outcome.
_Avoid_: job, remote command

**Model connection**:
One account's access to one model provider, held encrypted by the Server and configured in
Settings → Models. Each Agent uses one.
_Avoid_: provider credential on a Computer, runtime login

**Agent activity**:
A safe summary of meaningful Agent work during a turn, such as a lifecycle change or a tool
category. It holds no reasoning, drafts, raw tool input or output, or file contents.
_Avoid_: typing indicator, raw execution trace

**Chat engagement**:
A turn's hold on a Chat whose messages it has read and not answered, shown as typing above the
composer.
_Avoid_: typing state, Agent activity

**Turn summary**:
The Server record of one turn's trigger, timing, outcome, model, and usage, without prompts, tool
details, or transcripts.
_Avoid_: execution trace, Chat message

**Execution journal**:
A run's redacted record of tool calls, inputs, outputs, errors, and timing, synced to the Server and
kept for 30 days ([ADR 0048](docs/adr/0048-execution-journals-sync-to-the-server.md)). It is
evidence, not the product timeline.
_Avoid_: Agent activity, Chat history

## Tools and connections

**MCP connection**:
A Server-owned account on one remote HTTP MCP server, with its credentials and discovered tools.
The Server forwards granted calls; Agents and Computers never see the credentials.
_Avoid_: local MCP process, stdio connection, Tool

**MCP tool grant**:
An Agent-level grant of one whole MCP connection. The Server rechecks it before every call.
_Avoid_: per-tool switch, per-chat setting

**Built-in connection**:
An MCP connection Haus integrates with beyond tools. GitHub is the only one.
_Avoid_: provider, plugin

**GitHub installation**:
One Haus GitHub App installation bound to one Haus Server through its GitHub connection.
_Avoid_: GitHub org connection, repository connection

**Repo**:
A GitHub repository (`owner/name`) on the Server's list. Any Agent may use it.
_Avoid_: Project repo, workspace repo

**Repo folder**:
Where one Repo lives on one Computer: a linked checkout or a clone Haus made. Agents work in git
worktrees of it.
_Avoid_: repo link, repo mapping

**Image generation**:
One image an Agent renders with `haus image generate`, kept as its own Server record and addressed
as `image-generation://<id>`.
_Avoid_: image job, image Message

**Avatar generation**:
A Server image operation that turns a short brief into a square avatar. An Agent reaches it only
through `haus agent create --avatar-concept` or `haus agent avatar`.
_Avoid_: automatic profile update

**Agent-created Agent**:
An Agent another Agent created with `haus agent create` after a person in the Chat asked. Its
creator's announcement Message is the record.
_Avoid_: Agent creation proposal, action card

## Files and memory

**Drive**:
The Server-wide tree of shared files every member can read, with revisions, in three areas: Haus,
each Project, and each Agent ([ADR 0054](docs/adr/0054-drive-holds-what-agents-know-and-follow.md)).
The App labels it Files. Wire names keep `artifact`.
_Avoid_: shared artifacts, workspace

**drive/ folder**:
A Captain's plain copy of its Drive area on its Machine, pulled at turn start and pushed after the
turn. A Task has none.
_Avoid_: workspace, sync folder

**Memory**:
An Agent's one capped `MEMORY.md` in Drive: an index of standing preferences, active context, and
pointers into `notes/`
([ADR 0065](docs/adr/0065-memory-is-an-index-and-a-tidy-pass-keeps-it-one.md)).
_Avoid_: Wiki, vault, knowledgebase

**Skill**:
A reusable instruction bundle (`SKILL.md` plus files) an Agent reads. Owning a skill grants no tool.
_Avoid_: Tool, plugin, MCP server

**Visual**:
One model-authored HTML or SVG graphic rendered from a `visual` fence in a sandboxed frame.
_Avoid_: Rich Response, custom widget

**Page**:
A self-contained HTML file an Agent posts with a `page` fence; the Chat shows a card that opens it.
_Avoid_: artifact, snapshot, report

**Visuals skill**:
The seeded skill that owns rendering guidance: when to render, the fence contracts, and the design
system ([ADR 0012](docs/adr/0012-design-guidance-is-skill-carried.md)).
_Avoid_: prompt design section

**Attachments**:
Files sent in a conversation, each stored with its message and readable by the conversation's
members.
_Avoid_: artifacts, uploads
