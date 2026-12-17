# Haus Nova delivery plan

[Strata](../../docs/internals/strata.md) governs architecture and review.
[The inventory](parity/inventory.json) maps individual behaviors to Electron references.
Keep this file as the handoff across agents and context resets. The lead integrates one
journey at a time. Assign separate file ownership and a proof to each bounded task.

| Sprint | User outcome | Exit evidence |
| --- | --- | --- |
| 1 · First conversation | Open the Mac shell and exchange messages with Electron in #all | Isolated send, read, reload, screenshots and Server record comparison |
| 2 · Workspace | Navigate the real sidebar, commands, history, tabs, splits and windows | Reopen workspace and recover the correct destination, focus and draft. Spike browser compatibility early |
| 3 · Daily chat | Read and author rich conversations, replies and attachments | Long history, selection, input methods, reconnect, offline and retry journeys |
| 4 · Agent work | Manage Captains, Tasks, Decisions, Work, Search and notifications | Handoff and completion observed from both clients |
| 5 · Content | Use Drive, artifacts, web pages and file previews together | Browser isolation, navigation, persistence and content comparisons |
| 6 · Mac beta | Sign in, use settings, update and recover reliably | Account, accessibility, energy, launch, release and rollback proof before distribution |

## Sprint 1 handoff

`chat.all` ran successfully in an isolated fixture on 2026-12-17 UTC. Both clients received
one live message from the other. After restarting Nova and reloading Electron, the two
visible rows matched the Server’s IDs and order. Disabling the message-created refresh
made the live read fail. Restoring it made the journey pass again. Rerun
[`./nova.sh compare chat.all`](parity/README.md) to obtain current evidence.

The independent review caught a duplicate that could escape counting in a different
channel, offscreen Electron text and a transparent capture. The driver now checks all
three. We removed an unreachable read-only view, reused Apple request types and verified
both appearances. A second review found no remaining blockers.

At the end of Sprint 1, 1 of 42 inventory journeys had passed. Nova shows the latest
page of active channels on the worktree Server. Drafts last for the app session. Keep
Electron shipping while rich content, older history, sign-in and distribution are open.

## Sprint 2 · Workspace

Pending an unlocked foreground run for [`shell.tabs`](parity/README.md#tab-history-drafts-and-unread-messages).
The client keeps channel history per tab and drafts per chat. The Mac window supplies
focus and the visible message sequence. Odin draws the row and the unread badges.

- The first run showed the restored draft and the new message while macOS was locked.
  The badge correctly stayed unread. Require an active window in each client during
  the hidden interval and after reveal. Finish the comparison on an unlocked Mac.
- An isolated client check supplied an inactive viewport, then two visible sequences.
  The Server-backed list went from nine unread to one to zero. Native controls also
  passed background open order, Back, close and reopen, safe middle-click, draft
  insertion point and visible row checks. These checks alone do not establish parity.
- Review reproduced reversed background tabs and a duplicate fallback on channel removal.
  Navigation now has one writer. Two [regression cases](Tests/NovaClientTests/tabs.swift)
  cover insertion order and removed channels. Middle-click cannot submit a draft.
  Capture Electron only once the outgoing badge leaves the screen.

### Browser feasibility

A local macOS probe on 2026-12-17 used a disposable named `WKWebsiteDataStore` and an
independent `URLSession` with synthetic cookies. Back and Forward restored each URL. A
second process retained the website cookie. Neither session saw the other’s cookie.
Both temporary profiles were removed. Use a dedicated WebKit store for the first
[web page](../../docs/features/browser-tabs.md#desktop-ownership) in a right pane.

### Split-pane handoff

[`shell.panes`](parity/README.md#live-page-beside-a-chat) passed on 2026-12-17 UTC. A peer
posted a local page in `#all`. The right web view loaded once per client and remained live
through `#product` and Back. The draft returned intact. Each client identified the same
Server message. Nova also resized and closed the right pane. The comparison uses AppKit’s
link action after hit-testing. Physical mouse input still needs a foreground check.

Review caught a title arriving after the first paint. Native chrome now follows WebKit
title, URL, load and history changes. Reopening the same URL selects the live page. The
driver checks all chats for accidental draft sends. Keep `browser.tabs` uncovered until
real website compatibility, permissions, downloads, overlays and keyboard focus are
tested. Server, Computer and execution routing stay unchanged.

### Sidebar handoff

[`shell.sidebar`](parity/README.md#sidebar-order-and-folders) passed on 2026-12-17 UTC.
Both clients swapped the first two Projects and Captains with the keyboard, filed
Blippy, restored the folder after reload or relaunch, then removed it. The Server
confirmed the viewer and exact Captain ID. Both clients showed the same order with
`#all` first after the removal. The two Captains can start in either order.

Review traced an incorrect destination when a keyboard preview was canceled. Input now
resolves the row before restoring the order. Focus follows the chat ID. The journey
also cancels with Escape and checks focus. Reading a stored order could hide a sorting
bug, so both clients reveal the loose Captains again through their folder menus.
A separate 500-point window check moved row 2 to row 16. Escape scrolled back
and restored focus. Arrow keys reached the offscreen rows, and Return during
a second move opened the intended chat.

This journey covers keyboard order and folder membership. Pointer drag, task rows,
person DMs and the rest of the rail remain open. Electron stays on Home here and Nova
starts in `#all`. The foreground comparison is separate.
