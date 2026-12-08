---
summary: Architecture of the native Haus iPhone app. Module layers and dependencies, transport, the Store cache and launch snapshot, realtime recovery, optimistic sends, read tracking, the flipped transcript, keyboard handling, rendering choices, and sign-in.
read_when:
  - changing the iPhone app's module layout, transport, Store, or realtime handling
  - adding a dependency to apps/ios-swift
  - changing the iPhone transcript, composer keyboard handling, read tracking, or optimistic sends
  - deciding whether mobile behavior belongs in shared logic, native UI, or a web canvas
  - changing the iPhone app's extensions (Notification Service, Decisions widget) or what they share
---

# Haus for iPhone

`apps/ios-swift` is a native SwiftUI client, not a wrapper around the website. It uses the same
Haus Server, sign-in, and tRPC procedures as the App and adds no mobile backend. Android is not a
target. [iPhone app](../../specs/ios-app.md) owns the product contract: shell, routes, push and
link tables, and what each screen shows. This doc covers how the app is built.

## Layers

| Target | Owns | Depends on |
| --- | --- | --- |
| `HausModels` | Codable projections of first-party wire contracts, and pure rules such as `ChatReadLedger` and `OptimisticSendState` | nothing |
| `HausTransport` | tRPC HTTP and SSE, native OAuth, Cloudflare renewal, Keychain, AppSession | `HausModels` |
| `HausUI` | Reusable SwiftUI presentation | `HausModels` |
| `HausAppModel` | Feature models (`CaptainsModel`, `TasksModel`, `DecisionsModel`, and others) | `HausModels`, `HausTransport` |
| `HausApp` | `HausStore`, auth, streams, navigation, and the app target | all of the above |

`Package.swift` enforces the arrows: `HausUI` cannot reach transport, so it receives narrow models
and closures and never invents mobile-only records. Each Server procedure the phone calls is a
`HausProcedure<Input, Output>` in a per-area namespace, run by `TRPCClient.call`.

The app uses Apple frameworks only and no third-party Swift packages. The transport calls tRPC
procedures directly instead of an OpenAPI mirror or a community Swift tRPC library. Agent HTML is
the only web content (see [Rendering](#rendering)).

Two extensions ship inside the app. `HausNotificationService` presents pushes as communication
notifications. `HausWidgets` is the Decisions widget ([iPhone widgets](../../specs/ios-widgets.md)).
It reads a snapshot the app writes to the App Group through `DecisionsSnapshotStore`, never touches
the network, links only `HausModels`, and compiles a few self-contained `HausUI` files listed in
`project.yml` instead of linking all of `HausUI`. The store numbers each write before it reads app
state, so a slow write never lands after a newer one.

## Transport

`TRPCClient` runs queries and mutations on one URL session and SSE subscriptions on another
(`TRPCSessions`). Over HTTP/1.1 each held stream occupies a connection, and one shared pool of six
once gave every connection to streams, so queries and sends timed out. The stream session's limit
derives from the stream inventory with headroom. Its 45-second idle timeout rides the Server's
15-second SSE ping, so a quiet healthy stream never trips it and a dead socket is noticed within
one window. `TRPCSessionsTests` pins that a query completes while more streams are held than the
stock pool allows.

## The Store is a cache

Server state is canonical. The phone owns presentation, settings, optimistic rows, and its
in-memory `HausStore`. Offline, the UI renders only Server data already in that cache.

A cold launch paints from an on-disk `LaunchSnapshot` before the network answers: Servers, Chats,
Agents, members, and a few latest-message pages. It lives in Application Support so storage
pressure cannot purge it. It is scoped to the signed-in user and to `HausAppProtocol.version`, and
discarded on any mismatch. That protocol scope is the only on-device state a contract change has to
clear, because transcripts, read positions, and drafts live in memory. When a migration changes
sequences or unread state, bump the protocol so old snapshots are deleted unread.

Projections the shell renders every frame are memoized behind a structural contract. Their inputs
are private Store fields whose setters drop equal writes and retire exactly the projections that
field feeds. A new field a projection reads must join that block, and a projection reads its
observable inputs before its cache check, so a cached answer subscribes the view to the same state
a rebuilt one would. Parsed message bodies are memoized by id, content, and a reference revision.

Chat and Task timelines keep a 200-message window and evict the opposite edge when paging. The
App keeps loaded pages instead. The phone bounds memory and cell work on purpose, so recovery
reloads only the window a list holds ([Realtime](../api/realtime.md#transcript-cache)).

## Realtime

Events notify and reads recover ([Realtime](../api/realtime.md)). There is no replay or event
cursor. `HausStoreEventStreams.swift` runs one subscription per `RealtimeStream`, and each restarts
alone with capped backoff.

- Recovery is anchored to the subscription start (`RealtimeReconciliation`). A read that finished
  before a stream subscribed can miss a commit, so every successful start reconciles the
  projections that stream owns. A projection whose latest read began after that start is skipped,
  and starts that land together share one pass.
- Chat and Task events coalesce into targeted reads (`ChatRealtimeEffects`, `TasksModel.apply`):
  a tail read per loaded list, a `chat.message` read per changed annotation, one shared list read.
- Events carry no unread counts, so the phone never patches unread locally.
- `computer.onUpdated` also owns Agent presence: after a Server restart the streams resubscribe
  before the Computer reattaches, and only the attach event says presence came back.
- Refusals follow the coded `hausRefusal` only. `membership_lost` stops every stream, cancels
  in-flight reads, and purges the Server's state. `role_required` stops one stream.

## Optimistic sends

A send lands at once as the viewer's own row, drawn exactly like the durable row that replaces
it, with no send status. `chat.send` and `attachment.reserve` are idempotent by nonce, so
`IdempotentRetry` replays them through transport failures (1, 3, and 8 seconds), and a slow Server
shows nothing. A send that still fails stays in place, marked "Not sent", with Try Again (same
nonce, so a send that landed is not posted twice) and Delete. The row adopts the canonical message
id from the receipt, so its identity never changes when the durable row arrives. Failed rows are
Store state: they never patch durable history and are not persisted. `OptimisticTranscriptTests`
covers ordering and retries.

Lost connectivity is header state ("Connecting…" after two seconds), never a banner. Background
reads log their failures, and only a read the reader asked for says so in place.

## Read tracking

A message is read when it has been on screen, the same rule as the web App. `chat.markRead`
carries the highest sequence the viewport has shown. The flipped table's
`indexPathsForVisibleRows` plays the part of the web's `IntersectionObserver`. `ChatReadLedger`
holds the rule as one pure value: the mark is a high-water mark, each `(chat, sequence)` is
attempted once while in flight, a failure releases its claim without advancing, and nothing
acknowledges unless the app is frontmost. Only `openChatIDs` acknowledge. The `chat.read` event
owns the list refresh, so unread counts stay Server projections.

## The transcript is a flipped table

Both transcripts sit on `TranscriptListView` (`HausUI/Platform`): a `UITableView` scaled by -1, with
the newest item as row zero. This is what production chat clients use, and it replaced SwiftUI's
scroll-position primitives after they lost three device regressions in a row. Those primitives
resolve the bottom against estimated heights that are still moving on first layout, and every
correction re-entered the same moving layout. Inversion makes the resting state the scroll view's
own clamped origin, so a stranded viewport cannot happen, history prepends do not move the
viewport, and a rising keyboard lifts a resting transcript with the newest message still visible.

`TranscriptListView` owns the flip's UIKit seams. It hides the system edge effects, which compute
their region from safe areas the flipped table lacks. It uses the table's own long-press
recognizer, because a context-menu lift of a flipped cell renders upside down. A cell keeps the
height it first measured, so a tile or visual that changes height after layout reports through a
registry folded into the row revision.

## Keyboard

The Chat route ignores the keyboard safe area and reads the keyboard itself
(`KeyboardInset.swift`): a probe pinned to `keyboardLayoutGuide`, which follows a finger through
interactive dismissal, plus the end frame of `keyboardWillChangeFrame`. A keyboard frame counts only
while something is first responder. Do not go back to SwiftUI's keyboard safe area read through
the shell's `GeometryReader`: it floated the composer above the keyboard as a draft grew, went
stale across a pop, and trailed the finger through a drag.

The composer and attachment portal are a deliberate custom design. Fix defects inside them rather
than swapping in stock sheets.

## Rendering

The shell, navigation, transcript, composer, and Tasks are native SwiftUI. The one web content is
agent HTML: visual fences and pages render in a sandboxed `WKWebView` with the same document and
generated tokens as the App ([Agent-authored HTML](agent-html.md)). A web canvas never owns auth,
navigation, Server queries, or durable state.

- **Markdown** is parsed by `RichMessageBlockParser`, a line scanner rather than a grammar because
  it re-runs on every streamed chunk. An unterminated fence is code to the end of what arrived, and
  a pipe table appears only once its delimiter row lands.
- **Tables** draw in a native `Grid`, not a `WKWebView`, because a web view per table in a scrolling
  transcript is a content process per table.
- **Attachments and avatars** are immutable Server records, so their disk caches answer hits with
  no revalidation. An async decode that lands after first paint must arrive through `@State` the
  body reads, or SwiftUI never repaints the placeholder.
- **Design tokens** come from the App's stylesheets through `bun run gen:ios-tokens`. `HausRadius`
  derives its tiers from the desktop radius, and a box forced to an exact side derives its corner
  from the side.
- **Glass** marks the navigation hierarchy only. Transcript rows, previews, sidebars, and settings
  groups stay opaque. The app targets iOS 18 and uses Liquid Glass on iOS 26 with an opaque
  fallback.
- **A sheet's navigation stack keeps the system bar on every screen**, root included. A root that
  hides the bar while pushed screens show it lays the incoming screen out against the wrong top
  inset for the whole transition.
- Icons are hugeicons stroke-rounded, the App's family. SF Symbols stay where the system owns the
  grammar, such as menus and `ContentUnavailableView`.

## Sign-in

Sign-in runs `ASWebAuthenticationSession` against Server `/auth/start` with S256 PKCE and the
`haus://sso-callback` callback, then exchanges the code with Cloudflare Access directly, with no
client secret. The AppSession stays in memory. Cloudflare tokens and the Haus resume token live only
in the Keychain actor, and one refresh task renews each grant. A user change remounts the Store, so
nothing carries across accounts. Sign-out clears Keychain credentials, image and attachment caches,
and the restored destination before it swaps the root.

Debug builds with a loopback `HAUS_DEV_SERVER_ORIGIN` sign in through `/auth/dev/session`, so
Simulator needs no Google account. Release builds have no development path.
