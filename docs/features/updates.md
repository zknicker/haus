---
summary: The sidebar updater and offline Computer attention. What the one-click updater offers, how it runs App, Computer, and website updates in order, how it reports progress and failure, and when an offline Computer gets attention.
read_when:
  - changing the sidebar updater, its tooltip, its progress, or update sequencing
  - changing how offline Computers appear outside Computer settings
  - changing App, Computer, or website version presentation
---

# Updates and Computer attention

The sidebar updater is a one-click control for release work Haus knows is needed and can do now.
It is not a compliance report for every machine. The desktop App contributes its native updater
state, each connected Computer its installed version and update state, and the hosted website a
reload when a new build ships.

## What it offers

- An App update shows only when the native updater reports one; a newer release alone is not
  enough.
- An offline Computer offers no update from its last reported version, which may be stale.
- The updater trusts the Server's Computer list and shows nothing until that list first loads, so
  it never flashes an update the list would take back.
- The tooltip lists only what still needs attention, each Computer by name, such as
  **Computer · Home**. A failure includes its safe detail and one recovery suggestion.
- A website update shows **Update available. Reload Haus.** Reload is never automatic, because
  unsent drafts live in memory.

## One click, one step at a time

The button is the next useful action: download, progress, restart, or retry. One click runs the
App download first, then each reachable Computer in tooltip order, then offers the website reload.

- A current Computer is skipped, one already updating is watched, and an offline one is left for
  later. A failure never stops the next step; failures show when the run ends.
- The progress ring fills once over the whole run and never moves backward. The label names the
  step and its place, such as **Updating Computer · Home (2 of 3)**, and the tooltip names a
  silent phase, such as **Waiting for Agents to finish on Home**.
- While a run is active, the per-Computer Update button in Settings is disabled.
- The App never restarts on its own. When a run ends with the App update downloaded, Haus asks
  **Update ready** with **Restart now** or **Later**.

## When an update stalls

- A requested update, or any update phase, that does not advance within two minutes becomes a
  failure with a retry. A Computer that keeps reporting the same phase, such as waiting for a long
  Agent turn, is never failed while it reports. The Server stamps reports with its own clock.
- A Computer that disconnects mid-update stays visible until that bound, then reads as
  unconfirmed with a prompt to reconnect it. When it reconnects, the restarted Computer reports the
  real outcome from the version it started on.
- The Server refuses to check or start an update without a live Computer connection.

## Offline Computers

Owners and Admins see a yellow sidebar button once a Computer has been offline for ten seconds.
Its tooltip lists each offline Computer and when it last connected, and clicking opens the first
one in Settings. A disconnect expected during an update restart is suppressed until it outlasts
the stall bound.
