---
summary: The App's shell — an icon rail of sections, a sidebar of Projects led by the #all team room, reorderable Captain rows and folders, Tasks and People, with Home as a prompt box; where each sidebar fact comes from.
read_when:
  - changing the icon rail, the sidebar, its header, or Home (Home's background is in appearance.md)
  - changing what a sidebar row reads or shows
---

# Capy shell

The Capy shell is the App's shell, built toward the
[Capy product model](../proposals/capy-product-model.md). It replaced the old sidebar and the
unread Inbox page in J4; there is no flag. The Inbox came back as the page of open Decisions
([ADR 0066](../adr/0066-decisions-are-what-needs-you.md)).

## The shell

- **Icon rail.** A narrow column left of the sidebar, as in OpenBot (`ShellRail`,
  `features/shell/shell-rail.tsx`). At the top, icon-only with a tooltip each: Inbox, Issues,
  Tasks, Drive, and Activity (`capy-rail-sections.tsx`). Drive opens the Files route
  (`/s/<slug>/artifacts`). All five are real links: a modified or middle click opens a tab, hover warms
  the route, and the open one is the current page, wearing the sidebar row's fill. Each has a
  shortcut its tooltip shows, also listed in Settings > Shortcuts and on its command-menu entry:
  ⌥⌘1 Inbox, ⌥⌘2 Issues, ⌥⌘3 Tasks, ⌥⌘4 Drive, ⌥⌘5 Activity (Ctrl+Alt
  off the Mac; `features/shortcuts/rail-shortcuts.ts`). ⌘1–9 stay with desktop tabs. On the
  desktop they work while the App has focus, not while a web page in a tab does. The sections sit
  at the rail's vertical center; at the bottom is your avatar menu (Settings, ⌘, on the desktop;
  Sign out; the version). The rail is always
  shown; hiding the sidebar hides only the sidebar. On the desktop it sits on the window canvas
  under the traffic lights; on the web it runs the window's height on the old sidebar tint, the
  shell's one chrome step.
- **Sidebar.** It shares the content's ground. Top to bottom: a header row with a Search field
  that fills the row (opens the command menu, ⌘K) and one "+" New menu, then Projects (led by the
  #all team room, with no section header), Captains, Tasks, and People. The New menu holds every create the
  sidebar offers: New task (opens Home with its prompt focused; disabled with the reason while the
  Server has no Captain), New Captain (Owners and Admins), and New project. Sections carry no "+"
  of their own; the Captains label shows a "…" on hover holding New folder. On the web the Haus mark (opens Home) rides the titlebar strip above the header.
  - The rail's Inbox link opens `/s/<slug>/inbox`, the open Decisions addressed to you, oldest
    first (ADR 0066). It is a real link (a modified or middle click opens a tab), reads as the
    current page there, and carries an accent badge with your open Decision count while you have any.
    On the page, 1–4 answer the selected Decision and J/K move between them, only while the Inbox
    is shown in the pane you are using. A Decision notification opens the Inbox on that Decision
    (`?d=<decisionId>`).
  - Section headers ("Captains", "Tasks", "People") are quiet 13px muted labels whose caret
    shows on hover. Clicking a label folds its section, and a folded section keeps its caret. The
    section labels and the row icons share one left edge. Projects have no header.
  - Every Captain is a compact row: a 24px avatar filling the row's mark box, the name (semibold
    while its DM is unread), and the working dots while the Captain works, with no age beside
    them. Resting the pointer on a row for 400ms opens the Agent hover card past the sidebar's
    trailing edge (`captain-row-hover-card.tsx`).
  - Captain rows reorder exactly as Project rows do: drag, or from the keyboard (Space picks a
    row up, the arrows move it, Space drops, Escape cancels), with the same screen reader
    instructions and announcements naming the Captain. Both use `SortableSidebarList` and
    `useSortableSidebarRow` (`features/shell/`). Each order is kept on this device per Server
    in local storage (`haus.sidebar.captains.<serverId>`, `haus.sidebar.channels.<serverId>`);
    Captains or Projects not yet in the saved order follow it in their default order.
  - Captain folders, as in Capy, are each person's own and synced (`captainFolder.*`; see
    [Agents → Captain Folders](../api/agents.md#captain-folders)). The Captains in no folder
    come first, then each folder in creation order: a quiet muted label (regular weight, unlike
    the section labels) over its Captain rows. Rows reorder within their group (the loose rows,
    or one folder); one saved order covers every group, so a reorder in one folder leaves every
    other row in its place. A folder label folds its rows
    like a section label, and the fold is remembered on that device only. Its right-click menu
    and hover "…" offer Rename and Delete folder; deleting puts its Captains back among the loose
    rows. A Captain row's right-click menu has Move to folder: each folder (the current one
    ticked), New folder… (creates one with that Captain in it), and Remove from folder. Every
    change applies optimistically. Rows cannot be dragged into folders: the sidebar's drag
    reordering uses dnd-kit, not React Aria drag and drop.
  - A click opens your DM with that Captain; hover warms the DM and the Captain's record.
    Right-click opens the old sidebar's DM menu (open in a new tab or pane, Profile, which opens the Captain profile modal over the page,
    Attachments on desktop), and People rows carry the same menu.
  - #all is the team room (ADR 0059): the sidebar's first row, outside the drag order, never a
    Project, and never a choice in Home's Project picker.
  - A Project row is its mark, its name and its last activity (the chat's `lastActivityAt`). An
    unread Project's name is semibold; no dot marks it. Projects reorder by drag or from the
    keyboard, as Captains do (`sidebar-projects.tsx`).
  - A Task row leads with its progress disc, or the working spinner while it works, in the same
    24px mark box as a Project's icon, so the two sections' titles start on one edge. It ends in
    its last activity: the Task's `lastActivityAt`, when its chat last had a message. An unread
    Task's title is semibold. Active Tasks sort newest first; nothing moves a row ahead of that
    (ADR 0066).
  - Last activity is compact and muted, as in Capy ("16m", "1w"); a row with none shows
    nothing, and no trailing column is reserved. A long name fades out at its end instead of
    ending in an ellipsis.
  - Hovering a Project or Task row, focusing it from the keyboard, or opening it puts Sidebar's
    row actions where the time was: `…` opens the same menu as right-click, and a Task row adds
    Archive before it. Resting the pointer on the row for 400ms opens its hover card past the
    sidebar's edge, like a Captain row's: a Task's title, short id, Project, Machine and model; a
    Project's name, last activity and members (`features/shell/sidebar-hover-card.tsx`).
  - Right-clicking a Task row opens it, opens it in a new tab on desktop, and offers the Tasks
    page's State (active or archived) and Copy reference sections
    (`features/tasks/task-menu-sections.tsx`).
  - Unread is the row's semibold name, never a mark. Nothing marks a row's icon or avatar.
  - People lists person-to-person DMs and appears only when you have any.
  - Alt+Down and Alt+Up open the next or previous row with unread messages, in sidebar order
    across the team room, Projects, Captains (in their saved order), open Tasks and People,
    wrapping at the ends.
- **Footer.** Only the update status and the offline Device chip, when there is one; the
  section icons and the account moved to the rail.
- **Removed.** The unread Inbox row and page, the Direct messages section, the Files row, and the
  top Settings gear. The breadcrumb's "Haus" opens Home, a new desktop window starts on Home, a
  desktop tab on Home reads "Home" with a home glyph, and Cmd+K offers Home in place of Chat.
  Every row carries its own unread state, so ADR 0038's unread-only rule still holds; the Inbox
  holds open Decisions, not unread chats.
- **Home.** The Server's default route renders Home: a Project chip, left-aligned
  above a compact stock `PromptInput` (size `sm`, a `max-w-xl` measure) placed a little above the
  middle, as in Capy. The placeholder is "Start a Task", and Send sits in the card's bottom
  corner. A quiet row under the card holds a Machine picker (the Server's attached Computers; no
  Cloud in v1), the model picker, and a repo picker. The model picker is HeroUI Pro's stock
  `ModelSelector` (`home-model-picker.tsx`): a chip with the model's mark and name opens a
  popover with "Search models" over the runner's catalog grouped by provider, unconnected
  providers disabled, and the stock Effort slider under the list. The slider steps through only
  the picked model's efforts and hides when a model has fewer than two; Max carries the stock
  Max sheen. Effort starts at the model's default, and a picked effort carries to the next model
  when it supports it. There is no Fast mode or favorites. The repo picker offers "No repo" and the
  Server's repos (`repo.list`); with a repo picked a branch picker follows, listing its default
  branch first and its other branches (`repo.branches`), and reads "Default branch" disabled
  when GitHub cannot list them. Nothing here is remembered between visits. The Project
  chip and the pickers row start their marks on the placeholder's text edge. There is no
  attachment action or mic. The Project chip lists only real
  Projects (`project.list`), and the Machine defaults to that Project's default Machine. Behind the composer sits the
  theme's Home background, a built-in pattern or an uploaded image picked in Settings >
  Appearance > Background (see [Appearance](appearance.md#home-backgrounds)); the content area
  is a positioned, isolated layer above it. A Device's low-disk warning, which the Inbox carried,
  sits above the composer for the Owner or Admin who attached it.
- **First run.** A new Haus starts with no Captains and no Projects. Until both exist, Home shows a
  stock `EmptyState` in place of the composer that names what is missing and offers "Create a
  project" and, for Owners and Admins, "New Captain"; a Member reads that an Owner or Admin adds
  Captains. A Captain needs a device, so with no Captains and no Devices an Owner or Admin is led
  to "Add a device" (Settings › Devices) and "New Captain" waits, with a line saying why; a Member
  reads that an Owner or Admin connects a device and adds Captains. The theme's Home background
  sits behind it as it does behind the composer. Home draws nothing while the Captain or Project
  list loads. It reads the Device list (`computer.list`) only for an Owner or Admin with no
  Captains, waits for it only then, and treats a failed read as no Device. The sidebar keeps the
  Captains header with nothing below it and no Project rows (`home-state.ts`).
- **Activity.** The Captain activity strip (each Captain's 7-day tokens with the spike
  flag, and "N running" with its popover) heads the Activity page.

## Where the sidebar reads from

Everything the sidebar shows is live Server data; nothing is a placeholder. The sidebar's structure (which sections, which ids,
in what order) is `capySidebarSections` in `features/capy-shell/sidebar-layout.ts`; each row
projects its own entry through `features/capy-shell/sidebar-model.ts` from a narrow `select`
(`use-capy-sidebar-rows.ts`), so a message re-renders only the row it changes
(`capy-sidebar-render-isolation.test.tsx`).

| Field | Source |
| --- | --- |
| Captains, their working state, DM unread | Live (`agent.list`, `chat.list`) |
| Projects and their unread counts | Live (channels in `chat.list`) |
| Active Tasks | Live (`task.listActive`) |
| People | Live (person DMs in `chat.list`, names from `member.list`) |

## Home's send path

Sending starts a Task with `task.start` in the chosen Project, on the picked Machine and model at
the picked reasoning effort, with the picked repo checked out on the picked branch (sent as
`ref` only when it is not the default branch) before its first turn, and with the ask as its
first message; the Server titles it (`planHomeTask` in
`features/capy-shell/home-send.ts`). Each ask carries a `requestId`, kept until a start succeeds,
so a retried send answers the same Task. `useHomeSend` starts the Task and then opens
`/tasks/<shortId>`. While the start is in flight the composer shows its submitted state, and a
failed start keeps the text and shows the error under the composer.

## Activity strip

The Captain activity strip that headed the old Inbox now heads the Activity page
(`features/captain-activity/`): each Captain's 7-day tokens with the spike flag, and "N running"
with its Happening now popover. The desktop dock badge counts unread Chats and followed Tasks
(`useUnreadCount`). Notifications are in [Notifications](notifications.md).
