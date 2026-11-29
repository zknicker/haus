---
summary: The iPhone My Tasks widget contract. It covers what each Home Screen and Lock Screen size shows, the app-written App Group snapshot the widget reads without network, freshness limits, taps and their haus:// links, rendering modes, the Debug fixture, and the extension's signing.
read_when:
  - changing the iPhone widget, its snapshot, or the HausWidgets extension
  - changing what My tasks means on iPhone, or the Task activity order
  - adding a haus:// link the app opens from outside
  - signing or exporting a build that embeds the widget extension
---

# iPhone widgets

Haus for iPhone ships one widget, **My Tasks**: the Tasks the reader follows that are still
active, the same set as the Tasks tab's My tasks filter. It is the desktop Task list on the Home
Screen. Each row's face says whose work the Task is before the reader reads a word.

## What it shows

Every row is one line at every size: the Captain's squircle avatar with the Task's activity disc as
a badge at its bottom-trailing corner, then the title, truncated. A Task no Captain runs leads with
the round avatar of the person who started it, or a person glyph. Medium and large add the App's
status chip (Needs you, Working, Waiting, Failed, Idle) and the compact age (`now`, `5m`, `3h`,
`2d`). Rows sort by `TaskActivityStatus.listOrder` (needs you, working, waiting, failed, idle),
newest first within a status, as the Tasks tab does.

| Size | Shows |
| --- | --- |
| systemSmall | The ghost, "My Tasks", and the count; the top three rows with no chip, the badge carrying the status; "+N more". When nothing needs the reader: the ghost, "All quiet", how many are working, and their faces. |
| systemMedium | The header with "N active" and the top four rows. |
| systemLarge | The header and up to nine rows, then "All tasks". |
| accessoryInline | The top Task's title with its status as an SF Symbol. |
| accessoryCircular | The top Task's lead face with its badge. |
| accessoryRectangular | The top three rows as a small face and the title. |

With no Tasks the widget shows the ghost and "No active Tasks". With no snapshot, which is what
signing out or an expired or revoked session leaves, it shows the ghost and "Open Haus to sign in".

Tinted and clear Home Screens and the Lock Screen keep every row readable without color: portraits
render `accentedDesaturated`, the ghost, chips, and discs are accentable, monograms and person
glyphs become translucent plates, and every chip prints its status word.

## Data flow

The app writes, the widget reads, and the widget never reaches the network or the credentials.

1. `HausStore` builds a `WidgetSnapshot` (`HausModels`) from `task.listActive`: the followed, active
   Tasks, at most nine rows, plus the active and working counts and the Server id. It writes when the
   active Tasks, the Captains, or the members change (coalesced into the launch snapshot's two-second
   window) and when the app leaves the foreground. A row holds only what the widget draws, so an
   edit it cannot show leaves the snapshot equal.
2. `WidgetSnapshotStore` saves it as JSON in the App Group `group.chat.haus.ios`, beside each face
   the rows draw as a 120-pixel PNG named by its avatar URL. The app renders only the faces not on
   disk yet, from its own avatar cache. A write is skipped when the snapshot matches the one on disk
   and no face is new; faces no row draws are deleted.
3. After a write that changed the files, the app reloads the My Tasks timeline. Only medium and large
   draw ages, so only they carry more than one entry: every five minutes while a row is under an
   hour old, then at each hour or day an age label changes, at most 24 entries before the widget asks
   for a new timeline. Small and the Lock Screen sizes draw once per write.

Every write takes a number from the store before it reads the app's state, and a save lands only
when no later write has saved and no clear came after it started. A slow write, such as one still
rendering a face, never replaces a newer snapshot or brings back a cleared one.

Every transition to signed out deletes the snapshot and the faces: the sign-out button, and an
expired or revoked session once its account's Store is unmounted. Losing the Server the widget
shows does the same. Switching Servers replaces the snapshot once the new Server's active Tasks land.

**Freshness:** the widget is as fresh as the app's last run. While the app is in the background or
closed, a Task changing status does not reach the widget. Widget push updates are future work.

## Taps

Every tap is a `haus://servers/<serverId>/…` link (`HausLink`). The app queues it like a
notification tap: it waits for sign-in and the router, switches Servers first, and drops a link for
a Server the reader has left with a notice (specs/ios-app.md, Link route table).

- A row opens its Task: `haus://servers/<serverId>/tasks/<taskId>`.
- The header and "All tasks" open the Tasks tab: `haus://servers/<serverId>/tasks`.
- Small is one target: the top Task, or the Tasks tab when all is quiet.

## Debug fixture

A Debug build launched with `HAUS_WIDGET_FIXTURE=1` (`SIMCTL_CHILD_HAUS_WIDGET_FIXTURE=1` through
`simctl launch`) or `--haus-widget-fixture` writes nine Tasks across every status, led by the demo
Server's seeded Captains (avatars from `apps/server/src/development/seed-avatars`), a monogram
Captain, and a person, then reloads the widget. The signed-in writer stands down while the fixture
is on. Only Debug builds copy the seeded avatars into the app.

## Signing

The extension is the `HausWidgets` target, bundle id `chat.haus.ios.Widgets`, embedded in the app
and versioned with it. The app and the extension both carry
`com.apple.security.application-groups: [group.chat.haus.ios]`. Release export signs it with the
**Haus CI App Store Widgets** profile and fails when the IPA lacks `PlugIns/HausWidgets.appex` or
when the app or the extension lacks the App Group (docs/operations/ios-testflight.md).
