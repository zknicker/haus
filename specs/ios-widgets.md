---
summary: The iPhone Decisions widget contract (ADR 0065). It covers what each Home Screen and Lock Screen size shows, the app-written App Group snapshot the widget reads without network, write ordering and clearing, freshness limits, taps and their haus:// links, the Debug fixture, and the extension's signing.
read_when:
  - changing the iPhone widget, its snapshot, or the HausWidgets extension
  - changing what the iPhone shows for open Decisions outside the app
  - adding a haus:// link the app opens from outside
  - signing or exporting a build that embeds the widget extension
---

# iPhone widgets

Haus for iPhone ships one widget, **Decisions**: the reader's open Decisions, oldest first, the same
list as the Inbox (`decision.listOpen`, [ADR 0065](../docs/adr/0065-decisions-are-what-needs-you.md)).
It is a summary. Answering happens in the app.

## What it shows

Every row is one line: the asker's squircle face (a crew's carries the working badge), then the
question, truncated. Medium and large add the due chip ("Due tonight", or "Past due" in the critical
tint) and the compact age (`now`, `5m`, `3h`, `2d`).

| Size | Shows |
| --- | --- |
| systemSmall | The ghost, "Decisions", and the count; the top three rows with no chip; "+N more". |
| systemMedium | The header with "N need you" and the top four rows. |
| systemLarge, systemExtraLarge | The header, up to nine rows, then "All decisions". |
| accessoryInline | The top question with a glyph. |
| accessoryCircular | The top Decision's asker face. |
| accessoryRectangular | The top three rows as a small face and the question. |

With no open Decisions the widget shows the ghost and "Nothing needs you". With no snapshot, which
is what signing out, an expired or revoked session, or losing the Server the widget showed leaves,
it shows the ghost and "Open Haus to sign in".

## Data flow

The app writes, the widget reads, and the widget never reaches the network or the credentials.

1. `HausStore` builds a `DecisionsSnapshot` (`HausModels`) from `DecisionsModel.open`: per Decision
   its id, the asker (the Captain, or for a Task its Captain's crew), the face file, the question, the
   due label, and the age. It writes when the open Decisions, the Captains, or the members change
   (coalesced into the launch snapshot's two-second window) and when the app leaves the foreground
   (`HausStoreDecisionsSnapshot.swift`). Due labels are computed at write time.
2. `DecisionsSnapshotStore` saves it as JSON in the App Group `group.chat.haus.ios` under
   `Decisions/`, beside each face the rows draw as a 120-pixel PNG named by an FNV-1a hash of its
   avatar URL. The app renders only the faces not on disk yet, from its own avatar cache. A write is
   skipped when the snapshot matches the one on disk and no face is new; faces no row draws are
   deleted.
3. After a write that changed the files, the app reloads the Decisions timeline. The timeline
   redraws the ages every fifteen minutes for two hours, then asks again.

Every write takes a number from the store (`startWrite()`) before it reads the app's state, and a
save lands only when no later write has saved and no clear came after it started. A slow write, such
as one still rendering a face, never replaces a newer snapshot or brings back a cleared one.

Every transition to signed out deletes the snapshot and the faces: the sign-out button, and an
expired or revoked session once its account's Store is unmounted. Losing the Server the widget shows
does the same. Switching Servers replaces the snapshot once the new Server's open Decisions land.

**Freshness:** the widget is as fresh as the app's last run. While the app is in the background or
closed, a Decision opening or closing does not reach the widget. A Server-sent widget push is future
work (ADR 0065, Consequences).

## Taps

Every tap is a `haus://servers/<serverId>/…` link (`HausLink`). The app queues it like a
notification tap: it waits for sign-in and the router, switches Servers first, and drops a link for
a Server the reader has left with a notice (specs/ios-app.md, Link route table).

- A row opens its Decision over the Inbox: `haus://servers/<serverId>/decisions/<decisionId>`.
- The header, "All decisions", and the empty state open the Inbox: `haus://servers/<serverId>/decisions`.
- Small and the Lock Screen sizes are one target: the top Decision.

## Debug fixture

A Debug build launched with `HAUS_WIDGET_FIXTURE=1` (`SIMCTL_CHILD_HAUS_WIDGET_FIXTURE=1` through
`simctl launch`) or `--haus-widget-fixture` writes five open Decisions from the demo Server's seeded
Captains (avatars from `apps/server/src/development/seed-avatars`), one past due, one due tonight,
and one from a crew, then reloads the widget. Adding `HAUS_WIDGET_FIXTURE_EMPTY=1` writes none, for
the empty state. The signed-in writer stands down while the fixture is on. Only Debug builds copy the
seeded avatars into the app.

## Signing

The extension is the `HausWidgets` target, bundle id `chat.haus.ios.Widgets`, embedded in the app
and versioned with it. The app and the extension both carry
`com.apple.security.application-groups: [group.chat.haus.ios]`. Release export signs it with the
**Haus CI App Store Widgets** profile and fails when the IPA lacks `PlugIns/HausWidgets.appex` or
when the app or the extension lacks the App Group (docs/operations/ios-testflight.md).
