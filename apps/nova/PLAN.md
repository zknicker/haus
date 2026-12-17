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

## Next sprint

Start with `shell.tabs`. Record the Electron path for opening two destinations, switching
back and recovering the first draft, focus and unread state. Establish who owns navigation
before adding panes and windows. Scope any browser feasibility check to one existing
Electron journey. Keep Server, Computer and execution routing unchanged.
