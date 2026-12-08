---
summary: The iPhone Decisions widget contract (ADR 0066). What each size shows, the app-written App Group snapshot the widget reads without network, write ordering and clearing, freshness, taps and their haus:// links, the Debug fixture, and the extension's signing.
read_when:
  - changing the iPhone widget, its snapshot, or the HausWidgets extension
  - changing what the iPhone shows for open Decisions outside the app
  - adding a haus:// link the app opens from outside
  - signing or exporting a build that embeds the widget extension
---

# iPhone widgets

Haus for iPhone ships one widget, **Decisions**: the reader's open Decisions, oldest first, the same
list as the Inbox (`decision.listOpen`, [ADR 0066](../docs/adr/0066-decisions-are-what-needs-you.md)).
It is a summary; answering happens in the app. Sources live in `apps/ios-swift/Sources/HausWidgets/`.

## What it shows

Each row is the asker's face (a crew's carries the working badge) and the truncated question.
Medium and larger add the due chip ("Due tonight", or "Past due" in the critical tint) and a compact
age.

| Size | Shows |
| --- | --- |
| systemSmall | Ghost, "Decisions", count; top three rows, no chip; "+N more" |
| systemMedium | Header with "N need you"; top four rows |
| systemLarge, systemExtraLarge | Header, up to nine rows, "All decisions" |
| accessoryInline | Top question with a glyph |
| accessoryCircular | Top Decision's asker face |
| accessoryRectangular | Top three rows as face and question |

With no open Decisions it shows "Nothing needs you". With no snapshot it shows "Open Haus to sign
in".

## Data flow

The app writes; the widget reads and never touches the network or credentials.

1. `HausStore` builds a `DecisionsSnapshot` from the open Decisions
   (`HausStoreDecisionsSnapshot.swift`), with due labels computed at write time. It writes when open
   Decisions, Captains, or members change and when the app leaves the foreground.
2. `DecisionsSnapshotStore` saves JSON in App Group `group.chat.haus.ios` under `Decisions/`, beside
   one PNG per face the rows draw. A write that changes nothing is skipped; unused faces are deleted.
3. After a changing write the app reloads the timeline, which redraws ages every fifteen minutes for
   two hours.

Ordering: every write takes a number (`startWrite()`) before reading app state, and a save lands
only if no later write saved and no clear came after it started. A slow write never replaces a newer
snapshot or revives a cleared one.

Every transition to signed out (sign-out, an expired or revoked session) and losing the shown
Server deletes the snapshot and faces. Switching Servers replaces it once the new Server's Decisions
land.

Freshness is the app's last run. A Decision opening or closing while the app is backgrounded or
closed does not reach the widget.

## Taps

Every tap is a `haus://servers/<serverId>/…` link (`HausLink`), queued like a notification tap
([iOS app](ios-app.md)). A row opens `…/decisions/<decisionId>`; the header, "All decisions", and the
empty state open `…/decisions`. Small and Lock Screen sizes are one target, the top Decision.

## Debug fixture

A Debug build launched with `HAUS_WIDGET_FIXTURE=1` (or `--haus-widget-fixture`) writes five seeded
open Decisions, covering past due, due tonight, and crew; `HAUS_WIDGET_FIXTURE_EMPTY=1` writes none.
The signed-in writer stands down while the fixture is on.

## Signing

The `HausWidgets` target (`chat.haus.ios.Widgets`) is embedded in the app and versioned with it.
Both carry the `group.chat.haus.ios` App Group. Release export signs it with the **Haus CI App Store
Widgets** profile and fails when the IPA lacks `PlugIns/HausWidgets.appex` or either target lacks
the App Group ([TestFlight](../docs/operations/ios-testflight.md)).
