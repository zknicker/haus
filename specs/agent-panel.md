---
summary: The agent panel — a resizable right panel beside an agent conversation, toggled per chat, whose tabs come from its subject. The Captain panel (Overview, Issues, AGENTS.md, and Setup drill-ins) replaces the standalone Captain profile page; `agents/:agentId/:section` redirects into it, and `/captain/:agentId` lands on the Captain chat. The Task panel (Overview: linked Issues, pull requests, Machine, model, activity, archive and restore) sits beside a Task's chat on its page; inside a Captain chat a crew Task opens as a tab beside the Captain tab instead. Covers what each section reads, the defaults for the mock's open questions, and what is deferred.
read_when:
  - changing the agent panel shell, its toggle, width, persistence, or ⌘.
  - changing the Captain panel's Overview, Issues, AGENTS.md, or Setup drill-ins
  - changing how the App opens a Captain (strip, @mention, search) or its profile modal
  - changing the old Captain profile route or its redirect
  - changing the Task page's chat + side panel, its header, or its composer
  - changing how a crew Task opens as a tab in the Captain chat, or crew status in the Captain chat
---

# Agent panel

Every agent conversation is a chat with a right panel. The panel replaces the Captain profile page
([ADR 0038](../docs/adr/0038-destinations-open-as-tabs.md)'s hub) and becomes the Task page's side
panel in [ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md) step 6.
Visual spec: the Captain panel mocks (2026-11-26).

## Shell

- **Subject.** A chat has a panel when it has a panel subject (`AgentPanelSubject`): a Captain,
  for the Captain chat, or a Task by its short id, for the Task page. Channels and human DMs have
  no panel.
- **Tabs come from the subject kind.** Captain: Overview, Issues, AGENTS.md. Task: Overview. A chat
  kind with no tabs has no panel and no toggle.
- **Placement.** The panel sits beside the transcript inside the chat surface, on the web and in a
  desktop tab. It starts at 400px, resizes from its left edge between 320px and 640px, and the
  width is one App-wide preference saved on this device. It never takes more than half the chat
  surface, so a narrow desktop pane keeps a readable transcript, and in a window under 768px it
  covers the transcript until it is closed.
- **No band over the chat.** On desktop the transcript runs full height. The web keeps its chat
  identity row (docs/internals/react.md, "page band"), and the panel toggle sits at its far end in place of the
  workspace toggle (the Workspace drill-in browses the same files).
- **Toggle.** One toggle at a fixed spot, open or closed: the right end of the window tab row of the
  pane showing the chat or Task (desktop), or the far end of the page's band (web). The panel
  header carries none. ⌘. toggles the panel of the chat in the focused tab.
- **Persistence.** Open or closed, the selected tab, and the open drill-in are saved per subject on
  this device. A subject owns exactly one chat, so this is per chat. A Captain chat opens with
  the panel open on Overview the first time.

## Opening a Captain

- The Captain strip, an @mention, a transcript avatar, search, and the command menu all open the
  Captain's chat with the panel open on Overview (or on the drill-in they name).
- **Profile** opens the Captain profile modal (titled "Captain") over the current page, without
  navigating ([Agents](../docs/features/agents.md#product-surfaces)). It is the one profile
  editor, reached from a sidebar Captain's right-click menu, the DM chat header's •••, a
  desktop tab's menu, and the panel header's •••. The panel has no profile editor of its own.
- One function maps a Captain to the chat it opens (`captainChatRoute`): `/captain/<agentId>`,
  which lands on the Captain's one shared Captain chat (`/chats/<chatId>`). Every Captain gets that
  chat when it is created (`createCaptainChat`), so there is no implicit DM page.
- `agents/:agentId/:section` redirects to that chat with the matching view: `home` → Overview,
  `runtime` → Runs on, and `model`, `settings`, `automations`, `skills`,
  `permissions`, `workspace` and `activity` → that drill-in. A link that names a drill-in
  (the automation cause line) keeps this address as its href, so copy-link keeps the drill-in. Retired tabs (`overview`, `setup`), `instructions`, `profile`, `connections` and
  unknown sections land on Overview; a Member's `permissions` lands on Overview.

## Captain panel

### Overview

A compact header — avatar, name, `@handle`, and ••• — then these sections, in order. An empty
section hides. Rows are one line: glyph, title, then muted right columns ending in the age.

| Section | Reads today | After ADR 0062 |
| --- | --- | --- |
| Alert | The Captain's runtime, model-connection, or wake-pause issue (`AgentRuntimeIssue`). | Same. |
| Blocked | Open Issues this Captain created that are assigned to a person (`issue.list` by creator), then claims assigned to the Captain with no reply (dropped claims, ••• → Release). | Same. Tasks never appear here (ADR 0066). |
| Crew | Unfinished Tasks this Captain created (`task.list`, filtered by `createdBy`). A glyph for the Task's activity (Working, Waiting, Failed, Idle, drawn with the status disc), the title, then its pull request and age. The pull request reads "Open +38 −12" from `pullStatuses`, which holds only open and draft ones and failed deployments; with several, the one that needs someone shows. A Task linked from an Issue (`issue.taskIds`) reads "GEN-12 · title". No priority or key. | Active Tasks by `created_by_agent_id`, with the model when the record carries it. |
| Setup | Runs on, Model, and All settings with counts (reminders, skills). | Same. |
| Drive | AGENTS.md, WORKER.md and MEMORY.md with their age, and All files. | Same. |

### Issues

Issues assigned to this Captain (`issue.list` with `assignee: captain`), grouped by state: In
progress, Todo, Backlog, then Done and Canceled collapsed. Row: state glyph, code, title, the
assignee's chip when it is a crew Task, and age. The tab shows the open count. Reads and caches
follow [Realtime Events](realtime-events.md): `issue.onCreated` and `issue.onUpdated` each
invalidate the Issue lists.

### AGENTS.md

The Captain's `agents/<handle>/AGENTS.md`, rendered, with who last edited it and when. Edit
switches it to the Drive editor in place (the same text session, Save and Discard); Done returns
to the rendered file. A missing file shows one quiet line.

### Setup drill-ins

Runs on, Model, All settings, and from All settings: Automations, Skills,
Permissions (Owner or Admin), and Workspace. Each opens inside the panel under a back
arrow and reuses the Captain profile's section components. Activity opens the same way.

## Task panel

The Task page (`/tasks/<shortId>`) is the Task's chat with this panel beside it. Its header band
carries the trail (Tasks › title), Follow, the Task menu (Rename, Copy reference, Archive or
Restore) and, while the panel is closed, its toggle; the activity reads in Details → Status. The
composer has no delivery control and no footer: it sends the per-device **When a Task is working,
new messages** preference (Settings → Preferences; `steer` by default, or `interrupt` or `queue`).
In the Task's chat its agent's messages are named by the Task's model ("GPT-5.6 Sol"), as Capy
names thread rows, never by its Captain.

### Overview

Sections in order; an empty one hides.

| Section | Reads |
| --- | --- |
| Issue | Issues whose `taskIds` hold this Task (`issue.list`): state glyph, code, title, state. A row opens the Issue page. |
| Pull requests | The Task's attached pull requests (`task.get`). |
| Details | Started by (the origin message's author and place, "Zach · #product", with a chevron; the row opens the message in its chat; with no origin, the creator's name alone), Status (the activity, or Archived), Machine (with its health when not healthy), and model, each plain text in one value column. |
| Reminders | Pending one-time reminders on the Task: "Orbit checks back at 7:35". |
| Archive or Restore | `task.archive` / `task.unarchive`. Restore starts no turn. |
| Context | The Task agent's latest snapshot (`agent.context`), drawn by the Agent hover card's `ContextUsagePanel`; `agent.onContextUpdated` refreshes it. Hidden before the first settled turn. It is last because it loads after the Task, so nothing above it moves. |

The panel's open state is saved per Task like a Captain's, and it opens on the first visit.

### Crew Tasks as tabs in the Captain chat

The Captain page has one right panel, the Captain's. A plain press on a Task inside the Captain chat
(its preview card, a Task chip, or an Overview → Crew row) opens it as a tab in the chat column,
beside a tab named for the Captain ("Piper | Apply the listing price…"), as Capy opens crew
threads (`features/captain-tabs/`). The tab shows the Task's chat and its composer;
it has no Task panel. Its details live on the tab: the activity glyph, a hover card with status,
Machine and model (shown on keyboard focus too), and, for the selected Task tab, the Task menu
(Open Task page, Rename, Copy reference, Archive or Restore) and a close button at the end of the
row.

- The tab row shows only while a Task tab is open, so the plain Captain chat runs full height.
  Each tab owns a tab panel. Arrow keys move between tabs and Return or Space selects one, so the
  composer never takes focus mid-arrow. Closing the selected tab selects its right neighbor, else
  its left, else the Captain tab.
- Open tabs and the selected one are saved per Captain on this device. A tab closes itself once
  its Task no longer resolves or is archived. The URL stays the Captain chat's; `/tasks/<shortId>`
  still opens the Task page.
- A message reveal into the Captain chat (`?message=`, "Started by", Search) selects the Captain
  tab first, then reveals.
- Command-, Shift- and middle-click open the Task page on the web and on desktop (the web tracks
  the gesture and relays middle-clicks on `data-opens-place` targets, as desktop does). Every
  surface outside the Captain chat (the Tasks page, the sidebar, links) opens the Task page.
- The Captain chat shows no crew status lines. Crew status lives in Overview → Crew.

## Defaults for the open questions

- **Permissions** sits behind All settings, not in •••.
- **•••** (tooltip "Actions") holds Profile, which opens the profile modal, and the lifecycle
  verbs (Stop, Restart, Start fresh session, Full reset, Delete Captain). The avatar is changed by pressing the header's avatar, which opens the
  same photo menu as before.
- **Old DM history** is the Captain chat for now: the DM is the chat the panel sits beside.
- **Issues tab scope**: Issues assigned to the Captain only.
- **Blocked vs the alert**: connection problems are the alert; dropped claims stay rows.

## Deferred

- Expand (the panel full-width) and `+` to pin other Drive files as tabs.
- The Task panel's change summary (the turn-boundary `--stat` of each worktree,
  [tasks.md](tasks.md#worktrees-commits-and-pull-requests)): the Computer does not report one yet.
- The model column on Crew rows, until the Task record carries a model.
- The machine column on Crew rows, until a Task's Machine can differ from its Captain's.
- Opening an Issue from a row: the App has no Issue page yet, so Issue rows open nothing.
- A Crew filter on the Server: `task.list` has no creator filter, so Crew selects the Captain's
  Tasks from the Server's unfinished ones.
