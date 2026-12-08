---
summary: The App's shell. The desktop window band and card, the icon rail of sections (Inbox, Issues, Tasks, Drive, Activity), the sidebar of Captain tiles and rows, folders, Projects led by #all, Tasks and People, and Home, the prompt box that starts a Task, with its first-run state.
read_when:
  - changing the desktop window layout, the window band, traffic-light placement, or the sidebar toggle
  - changing the icon rail, the sidebar, its header, its New menu, or Captain pins and folders
  - changing what a sidebar row reads or shows, or unread row navigation
  - changing Home, its pickers, its send path, or its first-run state (Home's background is in appearance.md)
---

# App shell

The shell follows the Capy product model: Projects own Captains and Tasks
([ADR 0055](../adr/0055-projects-own-agents-and-tasks.md)), Tasks are agent sessions and Issues the
backlog ([ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)), and the UI
uses Capy names ([ADR 0058](../adr/0058-the-ui-uses-capy-names.md)). The Inbox holds
open Decisions ([ADR 0066](../adr/0066-decisions-are-what-needs-you.md)), not unread chats; every
sidebar row carries its own unread state.

## The icon rail

A narrow column left of the sidebar holds the sections: Inbox, Issues, Tasks, Drive, and
Activity, each icon-only with a tooltip and a shortcut (⌥⌘1 to ⌥⌘5, Ctrl+Alt off the Mac). ⌘1–9
stay with desktop tabs. Each is a real link, so a modified or middle click opens a tab. The Inbox
carries an accent badge with your open Decision count. Your avatar menu sits at the bottom with
Settings and Sign out. Hiding the sidebar never hides the rail.

## The desktop window

The desktop window has one layout and no layout setting. A thin band runs across the top: the
traffic lights, Back and Forward, and the sidebar toggle (⌃⌘S) over the rail and sidebar, then the
tab rows from the content's edge ([Desktop tabs](browser-tabs.md)). The sidebar toggle never
moves. Under the band, the rail sits on the window canvas, and one rounded card holds the sidebar
and the content. A page's own controls sit in a header row at the top of its content; a chat runs
from the card's top. Settings opens from the avatar menu or ⌘,, including while a web page has
focus. The web App has no band: the rail runs the full height beside the sidebar. How the window is
built is in [Window layout](../internals/app.md#window-layout).

## The sidebar

Top to bottom: a Search field (opens the command menu, ⌘K) and one **+** New menu, then Captains,
Projects, Tasks, and People. The New menu holds New task, New Captain (Owners and Admins), and New
project. New task is disabled, with the reason, while the Server has no Captain.

- **Captains.** A pinned Captain is a tile: its avatar with the name under it, an unread badge,
  and a presence dot (working, needs attention, paused). Resting on a tile opens its hover card.
  Unpinned Captains follow as compact rows. Pins and folders are per person and synced across
  devices ([Pins](../api/agents.md#pins), [Captain folders](../api/agents.md#captain-folders)).
  Every Captain starts pinned. Right-click a Captain for Pin or Unpin, Move to folder, and the DM
  menu. Clicking a Captain opens your DM with it.
- **Folders** hold unpinned Captain rows under a quiet label that folds. Folding is remembered on
  this device only. Rows cannot be dragged into folders.
- **Projects.** `#all`, the team room, is pinned first and is never a Project
  ([ADR 0059](../adr/0059-haus-starts-empty-without-cove.md)). Project rows reorder by drag or
  keyboard ([Chat](chat.md#places)).
- **Tasks.** Active Tasks, newest first: a state disc, the title, and an unread dot. Nothing jumps
  a row ahead of that order.
- **People** lists person-to-person DMs and shows only when you have any.
- Every row keeps the unread dot's slot, so names truncate at one edge.
- Alt+Down and Alt+Up open the next or previous unread row in sidebar order, wrapping at the ends.
- The footer shows only the update status and an offline Device chip.

Everything the sidebar shows is live Server data. The sections and their order come from
`capySidebarSections` in `apps/website/src/features/capy-shell/sidebar-layout.ts`.

## Home

The Server's default route is Home: a Project chip above a compact prompt box ("Start a Task")
placed a little above the middle, and a quiet row under it with a Machine picker and a model
picker. The Machine defaults to the Project's default Machine. The model picker lists connected
providers first. The theme's Home background sits behind it
([Appearance](appearance.md#home-backgrounds)). A Device's low-disk warning shows above the
composer for the Owner or Admin who attached it.

Sending starts a Task with `task.start` in the chosen Project, on the picked Machine and model,
with the ask as its first message, then opens it. A retried send answers the same Task. A failed
start keeps the text and shows the error under the composer.

### First run

A new Haus has no Captains and no Projects. Until both exist, Home shows an empty state that names
what is missing and offers **Create a project** and, for Owners and Admins, **New Captain**. With
no Devices, an Owner or Admin is led to **Add a device** first, because a Captain needs one. A
Member reads that an Owner or Admin sets these up. Home draws nothing while those lists load
(`apps/website/src/features/capy-shell/home-state.ts`).
