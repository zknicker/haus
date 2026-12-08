---
summary: Agent panel contract. A resizable right panel beside an agent conversation whose tabs come from its subject. The Captain panel (Overview, Issues, AGENTS.md, Setup drill-ins) replaces the Captain profile page; old profile routes redirect into it. The Task panel sits beside a Task's chat on its page; inside a Captain chat a crew Task opens as a tab instead.
read_when:
  - changing the agent panel shell, its toggle, width, persistence, or ⌘.
  - changing the Captain panel's Overview, Issues, AGENTS.md, or Setup drill-ins
  - changing how the App opens a Captain or its profile modal, or the old profile route redirect
  - changing the Task page's chat and side panel, its header, or its composer
  - changing how a crew Task opens as a tab in the Captain chat
---

# Agent panel

Every agent conversation is a chat with a right panel. The panel replaces the Captain profile page
and is the Task page's side panel
([ADR 0062](../docs/adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)).

## Shell

- A chat has a panel only when it has a subject (`AgentPanelSubject`): a Captain for the Captain
  chat, or a Task for the Task page. Channels and human DMs have none.
- Tabs come from the subject: Captain has Overview, Issues, and AGENTS.md; Task has Overview.
- The panel sits beside the transcript, starts at 400px, and resizes between 320px and 640px (one
  App-wide preference on this device). It never takes more than half the chat surface. Under 768px
  it covers the transcript until closed.
- On desktop the transcript runs full height with no band. One toggle sits at a fixed spot (the
  window tab row on desktop, the page band on the web); the panel header has none. ⌘. toggles the
  focused tab's panel.
- Open state, selected tab, and open drill-in persist per subject on this device. A Captain chat
  opens with the panel on Overview the first time.

## Opening a Captain

- Every way to open a Captain (strip, @mention, avatar, search, command menu) opens its Captain
  chat with the panel on Overview or the named drill-in.
- `captainChatRoute` maps a Captain to `/captain/<agentId>`, which lands on its one shared Captain
  chat. Every Captain gets that chat at creation, so there is no implicit DM page.
- `agents/:agentId/:section` redirects into that chat with the matching view. A link naming a
  drill-in keeps that address as its href. Retired and unknown sections land on Overview, as does a
  Member's `permissions`.
- The Captain profile modal is the one profile editor ([agents](../docs/features/agents.md#the-captain-panel-and-profile)).
  The panel has none of its own.

## Captain panel

- **Overview** sections, in order, each hidden when empty: Alert (`AgentRuntimeIssue`), Blocked
  (open Issues this Captain created that are assigned to a person, then dropped claims), Crew (its
  unfinished Tasks with their activity), Setup (Runs on, Model, All settings), and Drive
  (`AGENTS.md`, `WORKER.md`, `MEMORY.md`). Tasks never appear in Blocked (ADR 0066).
- **Issues** lists Issues assigned to this Captain, grouped by state, with the open count on the
  tab. `issue.onCreated` and `issue.onUpdated` invalidate the lists.
- **AGENTS.md** renders `agents/<handle>/AGENTS.md` with its last editor, and edits it in place in
  the Drive editor.
- **Setup drill-ins** (Runs on, Model, Automations, Skills, Permissions for Owners and Admins,
  Workspace, Activity) open inside the panel under a back arrow and reuse the profile's sections.
- The panel header's ••• holds Profile and the lifecycle verbs.

## Task panel

The Task page (`/tasks/<shortId>`) is the Task's chat with this panel beside it.

- The header band carries the trail, Follow, and the Task menu (Rename, Copy reference, Archive or
  Restore).
- The composer has no delivery control. It sends the per-device "When a Task is working, new
  messages" preference (`steer` by default, `interrupt`, or `queue`).
- In a Task chat, the agent's messages are named by the Task's model, never by its Captain.
- Overview sections, each hidden when empty: linked Issues, pull requests (`task.get`), Details
  (started by, status, Machine, model), pending reminders, and Archive or Restore. Restore starts no
  turn.

### Crew Tasks as tabs in the Captain chat

A plain press on a Task inside the Captain chat (its preview card, a chip, or a Crew row) opens it
as a tab in the chat column beside the Captain tab, as Capy opens crew threads
(`features/captain-tabs/`). The tab shows the Task's chat and composer, with no Task panel.

- The tab row shows only while a Task tab is open.
- Arrow keys move between tabs and Return or Space selects, so the composer never takes focus
  mid-arrow. Closing the selected tab selects its right neighbor, else its left, else the Captain.
- Open tabs persist per Captain on this device. A tab closes once its Task no longer resolves or is
  archived. The URL stays the Captain chat's.
- A message reveal into the Captain chat selects the Captain tab first.
- Command-, Shift-, and middle-click open the Task page. Every surface outside the Captain chat
  opens the Task page.
- The Captain chat shows no crew status lines; crew status lives in Overview → Crew.

## Deferred

- Expanding the panel full width, and pinning other Drive files as tabs.
- The Task panel's change summary per worktree
  ([tasks](tasks.md#worktrees-commits-and-pull-requests)); the Computer does not report one yet.
- A creator filter on `task.list`; Crew filters the Server's unfinished Tasks in the App.
