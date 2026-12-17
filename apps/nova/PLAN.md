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

Nova currently shows the latest page of active channels on the worktree Server. Drafts
last for the app session. Keep Electron shipping. The other 41 inventory journeys remain
uncovered, including rich content, older history, sign-in and production distribution.

## Sprint 2 · Workspace

Work in small comparisons. The active one is [`shell.tabs`](parity/README.md#tab-history-drafts-and-unread-messages).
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

This leaves real website compatibility, permission and download policy, overlays,
keyboard focus and the Electron comparison open. Keep `browser.tabs` uncovered.
Start `shell.panes` with one local link, two live panes and a preserved left draft.
Keep Server, Computer and execution routing unchanged.
