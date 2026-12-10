---
summary: Ownership, dependency, navigation, and rendering boundaries for the native Haus iPhone app, including how it opens Tasks (chat screen, read-only legacy details, origin previews, Home rows, reference chips, push routing).
read_when:
  - changing the iPhone app, mobile navigation, or native rendering architecture
  - changing how iPhone shows or opens a Task, its origin preview, its Home row, its chip, or a Task push
  - deciding whether mobile behavior belongs in shared logic, native UI, or an artifact web canvas
  - adding a dependency to apps/ios-swift
  - changing the iPhone app's extensions (Notification Service, Decisions widget) or what they share
  - changing how iPhone reads, shows, or answers Decisions (Inbox, chat cards, push routing)
---

# Haus for iPhone

`apps/ios-swift` is Haus's native iPhone client. It is a SwiftUI application, not a wrapper around
the website. Android is not a supported target. The app reuses the same production Haus Server,
Computer, Cloudflare Access Google sign-in, and tRPC procedures; it does not add a mobile backend.

## Architecture

The foreground [Agent voice-call preview](../features/voice-calls.md) adds an
authenticated Server WebSocket and native audio in `HausApp/Voice`. Server owns
OpenAI access and delegation into existing Agent delivery; the phone owns audio
capture, playback, captions, and call presentation.

The app is split into four focused layers:

- `HausModels` owns small Codable projections of the existing first-party wire contracts.
- `HausTransport` owns authenticated tRPC HTTP operations, SSE subscriptions, app protocol headers,
  native OAuth, Cloudflare token renewal, Keychain credentials, and Haus AppSession access.
- `HausUI` owns reusable SwiftUI shell, Chat, Task, and settings presentation with stock semantic
  controls.
- `HausApp` composes authentication, Server state, event streams, cache-like snapshots, navigation,
  and presentation adapters.

Two extensions ship inside the app. `HausNotificationService` presents pushes as communication
notifications. `HausWidgets` is the Decisions widget ([iPhone widgets](../../specs/ios-widgets.md)):
it reads the `DecisionsSnapshot` that `HausStoreDecisionsSnapshot.swift` writes through
`DecisionsSnapshotStore` (both in `HausModels`) to the App Group `group.chat.haus.ios`, and it never
reaches the network. The store is an actor that numbers each write before it reads the app's
state, so a slow write never lands after a newer one or after a clear. The extension links only `HausModels`. It compiles a handful of
self-contained `HausUI` files (the palette, Inter, the ghost paths, the Task disc, the Captain
monogram, the compact age), listed in `project.yml`, rather than linking all of `HausUI`. A widget
row or header opens through a `haus://servers/<serverId>/…` `HausLink`, which `PushTaps` queues
beside notification taps as an `OutsideOpen`.

`TRPCClient` runs queries and mutations on one URL session and SSE subscriptions on another
(`TRPCSessions`). Over HTTP/1.1, the local dev Server, each held stream occupies a connection, and
a shared stock pool (six per host) once gave every connection to streams so queries and sends
timed out. The stream session's per-host limit derives from the stream inventory with headroom, and
its 45-second idle timeout rides the Server's 15-second SSE ping (`sse.ping` in
`apps/server/src/haus-api/trpc.ts`), so a healthy quiet stream never trips it and a dead socket is
noticed within one window. The SSE reader drops `ping` frames. A loopback-socket test (`TRPCSessionsTests`) pins that a query completes while more
streams than the stock pool are held.

The transport intentionally calls the existing tRPC procedures directly rather than introducing an
OpenAPI mirror or community Swift tRPC dependency. Native sign-in uses Apple's
`ASWebAuthenticationSession` and the production-authorized `haus://sso-callback` return. Chat history remains canonical Server
state. Agent lifecycle events project `working`, `reading`, and `sending` to the same yellow working
presence used by the desktop App; `settled` immediately projects the terminal idle, error, or stopped
state. The app separately subscribes to semantic Agent activity and presents current plus recent work
from the existing `agent.activeActivity`, `agent.onActivity`, and `agent.activityHistory` contracts.

Lifecycle owns presence and activity only. A `sending` phase reads no transcript: committed
messages arrive through `chat.onMessageCreated` and its start reconciliation (see "Realtime
streams" below), so human and Agent sends recover the same way. Message rows
always come from Server reads, never from lifecycle text.

The open Chat and the open Task show who is answering them in their header, the App's ADR
0035/0036 feature in a phone shape. `HeaderEngagement` hangs a compact row just under the title as
an overlay, never as a row in the layout, so it comes and goes without moving the transcript
scrolling beneath it; the row sits on a band of bar material so a passing message never reads
through it. In a channel the row is the working Agents' 18-point avatars, overlapped and ringed
(three at most, then "+N"), followed by the hopping dots — no visible "is typing" words. Each new
thought drops as one glass bubble (`EngagementThoughtBubble`, "**Blippy** Found a timing race…",
one line, cut at 300 points) from under the row over the oldest visible messages, and the speaking
Agent's avatar lifts slightly while it shows. In a Captain chat the title already names the Captain, so
the row is that Agent's latest thought as a one-line secondary subtitle, crossfading as thoughts
change, with the dots trailing (only the dots before a first thought). A Task puts the same row
just under its header band, roster style. The band's
feathers are fixed lengths at its edges, never fractions of its height, so the row always sits on
full material. Tapping the row opens Working now (`WorkingNowSheet`); a bubble passes touches
through, so it never blocks a link or message under it. Working now is a small-detent sheet with
one live row per working Agent and its latest thought; it says "Everyone's done" and closes itself
when the last Agent finishes. It is the phone's stand-in for the App's hover recall.

Bubbles take turns through `EngagementThoughtQueue` (HausModels), a pure clock-driven state machine:
a bubble holds 2.2 seconds, yields after 1.5 seconds when another waits, and leaves 0.35 seconds
for its exit before the next drops in, so bubbles never overlap. Only an Agent's latest waiting
thought is kept, in the place its first one took, so a backlog never builds and every Agent gets
its turn. This deliberately replaces the App's single-line 5–7.5 second holds and spacing: a
bubble over the transcript should be glanceable, and the queue is what keeps several Agents fair.
The same words again from the Agent whose bubble is up add nothing. A waiting thought needs its
run still engaging the Chat, so an Agent that leaves without replying drops out of the row and
takes its waiting line with it; the bubble already up stays only while its Agent is held for a
`--done` reply.

Engagement and thoughts are Chat-scoped, so `HausStoreEngagement` subscribes to `chat.onEngagement`
and `chat.onThought` only for as long as the header row's task lives, re-reads `chat.engagements`
on every (re)connect, restarts a stream the transport will not retry with the Server-wide streams'
capped backoff, and reconnects after a background return. A newer Server never breaks the stream:
an engagement frame of an unknown type is skipped (`ChatEngagementFrame`), and an unknown end
reason reads as settled. `ChatTypingModel` keeps the App's reply hold: a `--done` reply holds its
Agent, in its place in the row, until the reply is in the transcript (two seconds at most).
VoiceOver reads the row as one element ("Blippy and Tiny are working", with a hint to open
details) and hears new thoughts as low-priority announcements, at most one every four seconds,
that never move focus. Under Reduce Motion bubbles crossfade in place with no drop and no avatar
lift. Like the header, the row stops growing past the largest standard text size; the bubble
stops at the first accessibility size. There are no haptics: this is ambient information. The
App's emoji faces are not ported.

A stopped Captain's chat says so above the composer (`StoppedAgentNotice`): one glass card on the
composer's own material with a stop glyph, "<Agent> is stopped", what that means, and a prominent Start
for Owners and Admins (`agent.start`, then an Agent directory refresh; a spinner stands in for the
label while it runs, a success haptic, and a native alert on failure). It is a deliberate product
notice, not send status: a stopped Agent will not see what is sent. An Agent
the Server paused after repeated failures (`wakePause`) explains why on its Chat-details profile,
in the App's `agent-wake-pause-model.ts` copy; the phone offers no Restart.

Debug builds use a local-only auth fixture. With `HAUS_DEV_SERVER_ORIGIN` set to a loopback origin,
the app posts to `/auth/dev/session`, which returns the fixed development user and the same opaque Haus
AppSession and resume-token shape as production. It calls the idempotent `server.developmentBootstrap`
procedure before loading the ordinary Server list. This avoids a Google account in Simulator and does
not add a development path to Release builds. A Debug build remembers the last validated loopback
configuration so launchers that omit process environment still use the same local Server. Restoring a
Debug session uses the same `/auth/dev/session` endpoint with its Keychain resume token. An explicit
sign-out keeps auto sign-in disabled across relaunches until the human taps “Sign in to local Server.”

Swift settings use one native sheet with one `NavigationStack`. Focused screens push within that
sheet, single-line identity values edit inline, and long-form values use a dedicated editor. The root
opens on a centered identity header that pushes the viewer's profile. Rows carry a short title and
show a single-line current value trailing, dropping it under the title only when it cannot fit;
long-form values such as descriptions preview as a subtitle. An up/down chevron marks an in-place
picker and a right chevron marks navigation. Explanations live in section footers. Preferences'
App icon picker (`AppIconRow`: Ghost, Pumpkin, or Nightcap) is a per-device choice with no Server
or theme coupling; iOS has no color themes. It reads `UIApplication.alternateIconName` each time
rather than mirroring it into `@AppStorage`, calls `setAlternateIconName` (`nil` for the ghost,
`halloween-icon` for the pumpkin, `christmas-icon` for the ghost in its nightcap), and on failure
logs and shows the icon the system still reports.
iOS's own "You have changed the icon" alert is expected. The icon never switches by itself; a
seasonal offer only asks. `.seasonalIconOffer()` sits on the authenticated shell (never onboarding
or sign-in) and, each time the app becomes active and nothing else is presented, asks the pure rule
`SeasonalIconOffer.eligible(on:calendar:currentIcon:records:)`. In October on the local calendar,
on the ghost, it offers the pumpkin ("Happy Halloween!"). After October, on a pumpkin that
season's offer chose, it offers the ghost back ("Same time next year?"). From 6 November through
December it does the same for Christmas: on the ghost it offers the nightcap ("Merry Christmas!"), and from January, on a
nightcap that season's offer chose, it offers the ghost back ("Packing up the decorations"). A
seasonal icon picked in Settings, or kept from an earlier season, is never nagged. The offer is a
medium-detent sheet with a bundled preview (`Resources/app-icon-preview-*`, since catalog app icons
cannot load as images). Showing an offer records it in `UserDefaults` whatever the answer —
`haus.appIcon.halloweenOffersShown` and `haus.appIcon.halloweenReturnOffersShown`, keyed by season
year (the year of its October), and `haus.appIcon.christmasOffersShown` and
`haus.appIcon.christmasReturnOffersShown`, keyed by the year of its December — so declining is
final for the season. `haus.appIcon.pumpkinFromOfferSeason` and
`haus.appIcon.nightcapFromOfferSeason` mark an icon the offer chose; any Settings switch clears
both. Debug builds take `-HausSeasonDate yyyy-MM-dd` and `-HausSeasonReset YES` launch arguments.
All
profile values and avatars originate from Server records; the app must not create mobile-only identity
state. On startup, iOS reports the signed-in Haus display name through `member.syncIdentity` before
reading the member list, matching the web app's default-handle bootstrap. The sync runs beside the
Chat and Agent list reads and is never fatal: a failure logs, the member list loads anyway, and the
sync retries with backoff, refreshing the member list once it lands. The same sync reports the device zone
(`HumanTimezone.deviceZone`, which leaves out a zone the Server would refuse, such as an offset);
the Server keeps it only while the human's timezone is blank. Profile's Timezone row pushes a
searchable list of every zone the phone knows and saves through `member.setTimezone`; Haus never
prompts when the device zone later differs. A human edits their
Server-scoped handle alongside their display name. Native validation mirrors
the shared handle grammar for immediate feedback, while `member.updateProfile` carries the active
`serverId` and Server remains authoritative for cross-human/Agent uniqueness. The app also reads
Computers through the existing `computer.list`
contract; an unavailable or role-denied Computer snapshot does not block the rest of Settings.

Owners and Admins open an Agent's Automations from its Settings profile (`AgentAutomationsView`):
scheduled Reminders, then Triggers, read through `reminder.list` and `trigger.list` and phrased by
`ReminderSchedulePresentation` and `ReminderCadence` in HausModels, ports of the App's
`reminder-schedule-presentation.ts` and `reminder-cadence.ts` with the same tests. Rows push a
Reminder detail (with `reminder.runs` and Cancel Reminder) or a read-only Trigger detail (with
`trigger.runs`). Trigger authoring and the Agent-wide history drawers stay in the App.

Owners and Admins can edit an Agent's runtime, model, and reasoning in its Settings profile through
`agent.configure`. Choices come from the runner catalog `modelConnections.list` reports
(`runnerModels`), as on the web; a Server without one offers none. The native reasoning
contract includes `default`, `low`, `medium`, `high`, `xhigh`, and `max`; `default` means the model is
not configurable, rather than an extra automatic-effort choice. A model change keeps a supported
effort or selects the model's concrete default. The editor explains next-turn application and the
session reset required by runtime/model changes or a Grok Build reasoning change.


Server-provided relative avatar URLs resolve against the configured Server origin, including local
development; no Swift surface hardcodes the production host or substitutes local seeded artwork.
An avatar URL names immutable bytes, and `AvatarImageCache` treats it that way twice over: decoded
images live in a process-wide `NSCache`, and the bytes behind them persist across launches in the
cache's own `URLSession`/`URLCache` on disk, fetched with `returnCacheDataElseLoad`. Immutability is
the license to ignore the Server's freshness headers — nothing the Server says can make a stored
avatar wrong — so a cold launch paints identities the human has already seen instead of holding
initials until the network answers. A synchronous lookup that misses the decoded cache reads those
bytes from disk in the same call, so the first frame after a launch already has the face; a URL with
no stored bytes is remembered as a miss until its download lands, so it is not read twice. Concurrent loads share the complete fetch, decode, and cache
insertion, so rows awaiting one URL receive one image instance. `AvatarImageDecoder` downsamples
to at most 384 pixels on the concurrent executor, covering the 84pt profile avatar at 3x without
retaining a full-resolution source for every small identity mark. Synchronous recovery after decoded
cache eviction uses the same bounded decoder over cached bytes.
An Agent's profile may call the same Server-owned `avatar.generate` procedure as the desktop
App with one short concept, from a capsule directly under the avatar it changes. Each returned image joins an `AvatarGenerationSession` that `SettingsSheet` keeps per Agent,
not the generation sheet: closing the sheet keeps the concept, every variant, and any run in flight,
and reopening resumes it. Tapping Save applies the variant on stage through the ordinary `avatar.set`
contract, and the session resets the next time the sheet opens after that save. Run ids never repeat,
so a result from a run superseded by a newer run or a save is dropped. A successful `avatar.set` is a
successful save even when the follow-up `agent.list` refresh fails; the store logs the refresh and
returns the Agent with the saved avatar URL. The existing native photo picker remains the
manual-upload path.

The generation sheet leads with a fixed 176pt circular stage at the size and shape the product
actually draws an avatar, so what the human approves is what every surface will show. Before the
first run it shows the Agent's current avatar, dimmed. Every variant, then the latest run while it
draws or after it fails, is a page of that circle, swiped in place; with two or more pages a small
glass `2 / 3` counter sits on the stage's bottom edge, and VoiceOver pages with the adjustable
action. A failed run's message stays on its own page while earlier variants stay selectable, and
Save is disabled while that page or the pending page is shown. A save failure is a native alert,
cleared when save is retried or the page changes. It is an ordinary scrolling sheet: Cancel and Save
are the navigation bar's own actions, Generate is one button inline under the concept field and is
disabled while the trimmed concept is blank, and the keyboard toolbar carries Done because a
vertical-axis field spends Return on a newline. Nothing is pinned above the keyboard, so raising it
never buries a control. Concept suggestions live inside the concept card while the field is empty,
and their row, like the `Drawing…` wait line under the stage, stays laid out when hidden, so nothing
below the stage moves between states. Drawing one avatar takes the image provider tens of seconds:
the operation carries its own request timeout well past `URLSession`'s 60-second default, the wait
is marked on the stage by a frame-clock ring (a still rim under Reduce Motion), and Cancel stays live
for the whole generation — only the save that writes the avatar holds the sheet open. No Server
failure reaches a human as a tRPC string; `AvatarGenerationFailure` maps each documented outcome —
unconfigured provider, capacity, authorization, missing owner, provider failure, unreachable Server
— onto one sentence that says what to do next. `AvatarGenerationDebugPreview` mounts the sheet over
fixture sessions (empty, one variant, several variants, generating, failed page, save error) from a
Debug launch argument, so every state is reachable in Simulator without a Server.

Channel appearance is Server state the iPhone app only renders. A channel's `icon` and `color` reach
`ChatSummary` unchanged, and `ChannelIconBox` draws the chosen glyph in its tinted box everywhere a
channel glyph appears: the sidebar, the chat header, the chat details hero, chat search results, and
the archived list. There is no appearance editor on iPhone. The color presets live in
`ChannelColorPalette` and mirror the App's `channel-color-options.ts`, which stays the source of
truth; a channel stores the preset id, so an unknown id renders the muted default rather than an
invented tint. The glyph geometry is a bundled JSON resource,
`Sources/HausUI/Resources/channel-icons.json`, regenerated with
`bun apps/ios-swift/scripts/generate-channel-icon-paths.ts`. That script reads the icon *names* back
out of the App's generated catalog rather than re-curating, so the two clients cannot drift apart;
it converts hugeicons' SVG elements into path data, and `SVGPathData` parses that into a SwiftUI
`Path` normalized from the 24x24 viewBox. `ChannelIconCatalog` decodes the resource once off the
main actor and caches each glyph's parsed `Path` on first use. Until it lands — and for any name the
catalog does not carry — the box renders the hash, so the glyph never changes size or position.

A stored body's edge whitespace is never layout. `MessagePresentation.body(content:)`
is the single presentation boundary that decides what a row says, and it trims leading and trailing
whitespace and newlines there, so both the row's `content` and its `richBlocks` derive from the
same trimmed body — an Agent reply ending in a newline no longer pays a blank text line of gap
before the next row or before the cards under it. The persisted Markdown is untouched, and interior
blank lines stay exactly as written.

A message body is Markdown, and the phone reads the block grammar the App renders for a settled
reply. `RichMessageBlockParser` splits the trimmed prose into blocks — paragraphs, ATX headings,
ordered and unordered lists with nesting, blockquotes, fenced code, thematic breaks, and GFM pipe
tables — and `RichMessageParser` still owns everything inside one, now extended with `**bold**`,
`*italic*`, `~~strikethrough~~`, and `` `code` ``. Two precedences make it predictable: a code span
and a Markdown link are opaque to the emphasis scan, so markup inside backticks stays literal and an
address full of underscores stays an address; and reference chips, ordinary anchors, and bare-URL
autolinks resolve inside every block, marks included. It is a line scanner rather than a grammar
because it re-runs on every streamed chunk — an unterminated fence is a code block to the end of what
has arrived, and a header row full of pipes stays a paragraph until its delimiter row lands, so a
table appears once and then grows a row at a time instead of reflowing. A single newline is still a
line break, the way `remark-breaks` makes it one on the App.

A fenced code block is a horizontal `ScrollView` whose text is fixed at its ideal size on both
axes (`RichMessageCodeBlockView`). A transcript cell is first laid out at UIKit's placeholder height,
and an unfixed `Text` truncated to one line there and never re-measured, so a thirty-line block
drew one line centred in a row sized for all thirty. The plate keeps the column's trailing margin
and fades its trailing edge while more of the longest line is off to the right. A fixed header
above the scrolling body carries the fence's language as a micro label (`CodeFenceLanguage`,
mirroring the App's `codeLanguageForFence`) and a copy button that copies the whole block.

Blocks draw as a `VStack` of `RichMessageBlockView`, and every run of running text — prose, headings,
list rows, quoted prose — goes through the same TextKit body the chips need, so selection, copy, the
row's long press, and link taps are exactly what they were. A table is a native `Grid` inside a
horizontal `ScrollView` rather than another `WKWebView`, because a web view per table in a scrolling
transcript is a content process per table: hairline rules between rows, a medium-weight muted column
label with no fill behind it, 12×8pt cells, tabular digits, and the `:---` / `:---:` / `---:`
alignment the delimiter row declares, with each body cell naming its column to VoiceOver. Cells draw
with `Text` over an `AttributedString`, not the TextKit view, because a column's width is decided by
what its cells ask for and the text view answers that with the whole paragraph on one line — so a
chip inside a cell keeps its identity ink and its weight and loses only its painted mark. Headings
are section labels rather than titles: the App's 19/17/13px ladder over a 14px body compresses to one
step above the phone's 17pt body for `#` and `##` and to body size below that, semibold throughout.
Fenced code sits on the App's secondary surface at the control corner and scrolls rather than wraps.
Task lists, footnotes, setext headings, backslash escapes outside a table cell, and syntax
highlighting inside a fence are deliberately not modelled.

Image attachments render inline as media tiles rather than file rows: the timeline downloads
through the same authenticated attachment route Quick Look uses, decodes a downsampled ImageIO
thumbnail off the main actor, and keeps the result in an in-memory `AttachmentImageCache` keyed by
attachment id so scrolling and re-renders don't re-download or re-decode; `body` reads the cache
synchronously so a recycled tile renders fully formed on its first frame. The bytes underneath
outlive the process in `AttachmentFileCache`, a disk cache in the user Caches directory keyed by
`(serverID, attachmentID)`, one directory per attachment holding the sanitized display filename
Quick Look derives its title and type from. A Server attachment is an immutable record, so a hit is
answered from disk with no revalidation, and only a miss reaches the transport's temporary download.
The returned URL is cache-owned: consumers render or preview it and never delete it. That inverts
`TRPCClient.downloadAttachment`'s caller-owned temporary file, which the cache takes over on the way
in — the transport still hands out a temp directory, and the cache is now the caller that owns it.
Concurrent opens of one attachment share a single download, and the finished file is moved into
place so a partial write is never observable at the cache path. The cache bounds itself to roughly
256 MB, evicting least-recently-used attachments after inserts; a hit stamps the file's date, so
attachments people reopen outlive ones nobody returns to, and a system purge of Caches costs only
the next open a download. It lives in `HausTransport` beside the filename sanitizer and download
it wraps, while `HausStore` owns the instance: what to cache and when to consult it is app state.
An async decode that lands
after first paint must arrive through `@State` the body actually reads — SwiftUI invalidates a view
only for state its body reads, so bumping a side-channel marker leaves a finished decode painted as
the placeholder forever. `AvatarView`, `AttachmentImageTile`, and `LocalAttachmentImage` all render
from such landed state, with the shared cache as the recycled-view fast path.

How many images a message carries decides its shape (`MessageAttachmentLayout`). One image is the
subject and takes the hero tile. Two or more are a set, and a set reads as one horizontal strip of
uniform fill-cropped squares (`MessageImageStrip`) rather than a stack of heroes that would eat the
screen. The square follows the message column — about three across it with the strip's 6pt gap,
bounded at both ends (`AttachmentImageStripSize`) — and anything past three scrolls sideways inside
a row that is never more than one square tall. Non-image attachments keep their file rows, below the
pictures. The strip is safe inside the transcript for the same structural reason the viewer's zoom is
safe inside its pager: with `scrollBounceBehavior(.basedOnSize)` a strip that fits does not bounce, so
its pan never begins and the table's vertical drag and long press see an untouched hierarchy. The
cell's content view is flipped on Y, which leaves horizontal direction, momentum, and hit-testing
exactly as they are.

The hero tile is the picture at its own size. `AttachmentImageTileSize.fitted` takes the image's
native point size — source pixels ÷ the display's scale — fits it inside 240x180 and never enlarges
it past that, then floors each side at 96pt so a tiny icon keeps a comfortable tap target; the bitmap
fill-crops wherever a floor or the width cap changed the aspect, which is also what keeps a panorama a
readable band instead of a 24pt sliver. Native size has to be measured against the source, not the
bitmap: every decode here is downsampled to a display budget, so `DecodedAttachmentBitmap` carries the
source's pixel size beside the decode, and a 4032-pixel photograph is not mistaken for a 480-pixel
one. A Server attachment record carries no pixel size, so a downloaded image's box is only knowable
with its bitmap: the tile reserves the largest box until then, and an image smaller than it settles to
its own box once, on its first decode. That settle, and an image that fails and falls back to its file
row, happen after the transcript cell measured the row, and a `UIHostingConfiguration` cell keeps the
height it first measured, so the tile reports it through `AttachmentImageTileRegistry.revision`, which
the screen folds into `rowRevision` exactly as it does a visual's height; without it the shrunken tile
drew over the text above it. A staged local file has no such gap — it is decoded before its
row lays out — so pending uploads render through the same tile and strip from `LocalAttachmentImageCache`,
which also serves the composer strip and the attachment morph, and the retired pending row's
replacement adopts the identical bitmap by filename and byte size, so a send never reflows.

Transparent images sit on the transparency grid in the transcript too, inside the tile's rounded rect
rather than full-bleed, at a finer 6pt square (`AttachmentImageCheckerboard.thumbnailSquare`) because
the viewer's 12pt grid inside a 96pt thumbnail is wallpaper rather than texture. The tone rule is the
viewer's, from the same `AttachmentImageBackdrop` classification. That classification is stored beside
the decode in `AttachmentImageCache`, so the grid arrives with the bitmap and never on its own: a
recycled tile reads both synchronously and a first decode brings both at once, and there is no frame
on which a transparent image is painted without its ground.

Tapping an image opens the attachment viewer, presented by the screen rather than the row.
Transcript rows are hosted in `UIHostingConfiguration` cells, which own no view controller, so a row
writes an `AttachmentPreview` request into a screen-owned binding and `MessageTimelineView` and
`TaskChatView` present from there. The card's motion is UIKit's zoom transition
(`preferredTransition = .zoom`): it grows out of the tapped tile, follows a finger anywhere over the
still-visible Chat as a rounding, shrinking card, and springs back or falls into its tile on
release — interruptible, retargetable, and Reduce Motion aware because UIKit drives it. That
transition needs a live `UIView` for its source, which SwiftUI's `matchedTransitionSource` cannot
reach across a hosting configuration, so each tile publishes an inert anchor into a screen-owned
`AttachmentImageTileRegistry` keyed by attachment id and wearing the tile's own corner radius. The
registry is asked again at dismissal, so a viewer paged to another image collapses into *that*
image's tile — a strip square exactly as a hero tile. A tile that scrolled away answers nil and takes
the system's fade, and so does a strip square scrolled out of its own row: it is still in the window,
just clipped, and the registry judges visibility against every ancestor that clips rather than against
the window alone, because a card growing out of a place nobody can see is worse than no card growing.

The transition's ground is the viewer's ground. For the whole open — including the interruptible
settle that runs on for about a second after the card looks full-screen — the card is a layer
clipped to the display's corner curve, and UIKit paints the still-lit Chat behind it. The default
dim is translucent, so wherever the card's corner fell short of the display's own, a wedge a couple
of points wide low on both sides and along the bottom edge, the Chat leaked through as a grey
hairline that vanished only when the transition ended and the clip came off. The viewer is a dark
room, so `UIViewController.Transition.ZoomOptions.dimmingColor` is opaque black: the gap can only
ever show the viewer's own backdrop. Nothing is delayed or hidden to achieve it, and the Chat is
still visible behind the growing card for the first part of the open.

The viewer opens on the frame of the tap, with no download step: the tile has already cached the
bytes and a decoded bitmap, so the first page paints `AttachmentImageCache`'s thumbnail
synchronously and replaces it with a full-resolution decode — sized to the display's longest side in
pixels — when that lands, held in the bounded LRU `AttachmentFullImageCache` and prefetched for the
adjacent pages. The replacement is a straight swap, not a crossfade: the two are the same picture,
and dissolving one over the other double-composites every partly transparent pixel. Pages are every
image the screen's transcript holds in transcript order, excluding pending messages, and horizontal
paging moves between them. Each page carries its own ground, decided by `AttachmentImageBackdrop`
from a downsampled scan of the pixels rather than from an alpha channel's presence — encoders emit
unused alpha channels routinely. An image with no visible transparency sits on black; one with
transparency sits on a full-bleed checkerboard whose tone is chosen against the artwork's own mean
luminance, so light artwork gets the deep grid and dark artwork the pale one. Chrome is a close
control and a share control over a scrim, and nothing else. Quick Look now serves only non-image
attachments.

Each page zooms. The zoomed view is a `UIImageView` inside a per-page `UIScrollView`
(`AttachmentImageZoomView`) rather than hosted SwiftUI, because a scroll view zooms by transforming
its zoomed view's layer: an image view's layer *is* the decode, so the GPU resamples the bitmap and
the picture stays sharp, where a hosting view rasterizes once at fit and every zoom past that
magnifies the rasterization. `AttachmentThumbnail`, `AttachmentFullImage`, and
`LocalAttachmentImageEntry` therefore carry the `CGImage` beside the SwiftUI `Image` drawn from it.
The full decode replaces the tile's bitmap inside the live scroll view and the reader's zoom and
position survive it: the two are the same picture, and the fitted box is compared with a
point of tolerance (`AttachmentImageZoom.needsRelayout`) so the rounding difference between a
480-pixel thumbnail and a display-sized decode does not reset the page. `AttachmentImageZoom` owns
the arithmetic — the fitted box, the ceiling (always 3x, more for a panorama that a 3x cap would
still leave a sliver, hard-capped at 8x), the double-tap target (fill, never below 2x, never past
the ceiling) and the rect that keeps the tapped point under the finger. Reduce Motion keeps the
zoom and drops the travel to it.

Gesture arbitration is explicit, and it is two rules rather than a pile of recognizer delegates. The
zoom transition installs `_UIContentSwipeDismissGestureRecognizer`,
`_UIParallaxTransitionPanGestureRecognizer` and `_UITransformGestureRecognizer` directly on the
presented hosting view. First, at fit the page's scroll view has content exactly its own bounds and
does not bounce, so its pan refuses to begin: the transition's drag-to-dismiss and the pager's swipe
see an untouched hierarchy and behave exactly as they did before zoom existed. Zoomed, it bounces
and its pan wins. Second, `UIViewController.Transition.ZoomOptions.interactiveDismissShouldBegin`
returns false while any page is zoomed, which is the transition's own door — a drag across a zoomed
image and a pinch back toward fit are the reader's gestures, not a dismissal, and the scroll view
never has to out-argue UIKit's recognizers to keep them. The close control is unaffected because it
dismisses programmatically. The session owns one `AttachmentImageZoomClaim` so a neighbouring page
laying out at fit cannot clear the zoom of the page in hand.

What that buys, in the reader's terms: at fit a pinch out zooms and a pinch in still dismisses
through the transition, because the scroll view is already at its minimum and only rubber-bands
while UIKit's pinch dismissal runs. Zoomed, pans scroll the image with rubber-banding and nothing
dismisses; a pinch back past fit returns to fit rather than dismissing. Paging is Photos': a
horizontal pan scrolls the zoomed image, and only once it is against its edge does a further swipe
page to the next image, which arrives at fit with dismissal live again.

A ```` ```visual ```` fence renders inline, the way it does on the web. `VisualFence` is a literal
port of the shared grammar in `packages/haus-api/src/widgets/visual/contracts.ts` — the same two
patterns, matched over UTF-16 so cursor arithmetic lands where JavaScript's does — and it runs once
per message, in `MessagePresentation`'s initializer. A message therefore carries two bodies: `prose`,
every text segment concatenated and trimmed into the one block that sits above the cards, and
`visuals`, the fences in the order they were written. `richBlocks` parse from `prose`, so a fence
can never leak into the transcript as raw HTML, and neither can it leak into a preview line —
`RichMessageParser.oneLinePreview` substitutes each fence with its fallback text (explicit title,
else the document `<title>`, else the first heading, else "Visual"). The Nth fence is a visual's
identity; content only ever appends while a reply streams, so ordinals never reorder.

`VisualSandboxDocument` is the same document the web builds: the same CSP with the same pinned
map CDN entries and no charting library (ADR 0033), the same base stylesheet that gives bare `<table>` markup the app's table look,
the same host-owned size reporter, and the model body last so a partial one still parses. The
opaque origin the web gets from a sandboxed iframe comes from `loadHTMLString(_, baseURL: nil)` on a
non-persistent data store; the main frame scrolls nothing, previews no links, and its navigation
delegate allows the one load it started and cancels everything else — an http(s) link the model
wrote opens in the system browser instead. Because the frame cannot scroll, the shared size reporter
wraps every `<table>` in an `overflow-x: auto` scroller before its first report, on both platforms:
inner overflow elements still scroll in WKWebView with `scrollView.isScrollEnabled = false`, so a
wide table pans horizontally inside its card while a vertical drag still scrolls the transcript.
Table layout itself is untouched, so a narrow table still spans the card, and the caption sticks to
the scroller's left edge — shrunk to its content, because a table-wide caption box has nothing to
hold on to — so a table's label stays readable while its columns pan. There is no browser to snapshot tokens off, so the published list
(`apps/website/src/agent-html/tokens.ts`) is resolved from the app's own stylesheets at build time:
`bun run gen:ios-tokens` walks `global.css`'s token-declaring imports in their import order —
the three feature sheets (`slot-text`, `chat.css`, `shell.css`) declare no published token and are
named as exclusions in the generator — folds `var()`, `oklch()`,
`color-mix()` and `calc()` down to literal values, and writes `AgentHtmlTokens.generated.swift` —
40 entries per scheme, the 38 published names plus the two derived chart-chrome declarations, with
the host-role remaps already applied. A bun test regenerates in memory and fails on any drift,
so the table cannot fall behind the stylesheets unnoticed. The card picks its scheme from
`@Environment(\.colorScheme)`, so a theme flip rebuilds the document and the frame reloads.

One of those 40 values is then deliberately overridden, and it is the only place the iOS card
diverges from the web's. The web ties `--app-ui-font-size` to the web chat's own 14px body, so a
card reads at the size of the transcript around it; the iOS transcript is SF `.body`, 17pt at the
default Dynamic Type size, and the snapshotted 14px reads visibly small beside it. So
`VisualTypography` resolves `--app-ui-font-size` from `UIFont.preferredFont(forTextStyle: .body)`
for the card's current `dynamicTypeSize`, and `VisualSandboxDocument` emits it after the generated
table so source order settles the conflict. An accessibility size therefore scales the card with the
transcript, and changing it rebuilds the document and reloads the frame the same way a theme flip
does.

Height is the screen's, not the card's. Transcript rows are hosted in `UIHostingConfiguration` cells
inside the flipped table, which re-hosts a visible row only when its own item changes or the
screen's `rowRevision` does (`TranscriptRowReconfiguration`, driven from `updateUIView`) — a height
measured inside a cell has nowhere to go. So `VisualHeightRegistry` holds measured heights keyed
by message id and fence ordinal, exactly as `AttachmentImageTileRegistry` holds tile anchors, and
`MessageTimelineView` and `TaskChatView` each own one. The screen folds the registry's
`revision` into `rowRevision`, which is what turns a frame's report into a re-render, a reconfigure,
and a row at its new height. A visual draws no shell — transparent, unbordered, filling the message
column, the same inline frame as the web (ADR 0031) — and uses natural document height,
with 240pt reserved until the first report, a 120pt minimum, and a 100,000pt resource guard for
pathological documents, matching the web. Height changes apply immediately without animation or
collapse controls. The transcript owns vertical scrolling; wide tables still pan horizontally.

A ```` ```page ```` fence names a self-contained HTML page in the authoring Agent's workspace
(the retired ```` ```artifact ```` spelling is not read).
`ArtifactFence` ports the App's `splitArtifactFences` and the shared props schema — opener mid-line,
terminator glued or on its own line, a strict `{path, title?}` object with a confined `.html`/`.htm`
path — and only a payload that passes becomes a card; anything else stays message text. Valid fences
leave the prose before the visual split runs, so their JSON never renders, and a preview line reads the
page's title (else `Page: <path>`). The cards sit under the visuals, as compact rows that read
nothing: tapping one presents `ArtifactPageSheet` from the frontmost controller (rows have no view
controller of their own), which reads the page through `agent.workspaceFile` — the App's Workspace pane
read — and draws it in `VisualWebView` with scrolling on, the app's tokens injected after `<head>` and
a viewport rule added when the page has none. Blank while it loads; a Computer that does not answer is
a calm unavailable state with Try Again, never an error string. A read that never reached the Server
(a `TRPCClientError.transport` whose `URLError` code means no route — `isNoConnection`), or a relay or
transport failure while the App's live streams are down (`isConnected` false), says the phone is
offline instead, since blaming the Computer would name the wrong thing to fix. The App installs the reader in
`ArtifactPageReader` at its root, beside `InAppReferenceRoutes`.

A link to a file in Files — its `stable_url`
(`/s/<slug>/artifacts/art_…`, absolute or root-relative, optionally `?revision=`) — is a reference
chip of its own, `.sharedArtifact`. `SharedArtifactLinkTarget` ports the App's
`parseSharedArtifactLink`: only an App origin this phone knows, the open Server's slug, and an `art_`
id qualify; another origin, another slug, or a workspace page key stays the website or path
reference it reads as. The scope rides a task-local (`SharedArtifactLinkScope.current`) that the
Store sets around each body parse from the active Server's slug and
`HausRuntimeConfiguration.appOrigins` (production's one origin; in Debug the dev Server origin plus
`HAUS_DEV_APP_ORIGIN`, the stack's website origin). A slug change retires every parsed body. The
chip wears the link's words (`Artifact` when the words are only the address) and the document mark
until `artifact.get` answers; then it takes the artifact's title and a file-kind mark, bumping
`sharedArtifactRevision` so drawn rows reparse. A failed read keeps the fallback and is not
retried in a loop. Its `.link` is an in-app `haus-artifact:<id>?revision=` address, so a tap never
reaches Safari: `InAppReferenceRoutes` presents `SharedArtifactSheet` from the frontmost
controller. The sheet's header shows the kind mark, title, creator (left out when the App cannot
name them), and relative update time. Its body comes from the revision's bytes, which are
downloaded through `artifact.download`'s five-minute signed link into a per-revision temporary
file, reused when the size matches and re-requested once when storage refuses an expired link.
Raster images use the attachment viewer's zooming scroll view, audio and video use AVKit, HTML uses
the page `VisualWebView`, and everything else (PDF, text, Markdown, CSV, code, office
files) uses embedded Quick Look. Share hands the file to the system share sheet. Missing,
forbidden, offline, and storage-off reads each get their own calm unavailable state.
`SharedArtifactReader` is the seam the App installs.

An Agent's message that answers a Reminder or Trigger fire carries a `cause` (ADR 0026), and the Chat
row draws `MessageCauseLine` under the bubble as a footnote: the clock or bolt glyph in a soft box of the
automation's ink, then the title. A
caused message always opens its own identity block. The phone has no hover card or Automations surface,
so the line is a statement, not a control. `ChatMessageCause` decodes the Server's current
`messageCauseSchema` and still decodes away on a malformed cause rather than costing the row.

An Agent-created Agent reaches the transcript as the creating Agent's own sentence and nothing else.
The `--say` text is the Message body, so every surface that renders a body — the Chat transcript and
a Task — reads the same trimmed text with the ordinary mention resolver, and the `@handle`
the announcement is required to carry resolves through `RichMessageParser` into the same reference
chip any other Agent mention gets. There is no provenance row and no `Open` control: the way to the
new Agent is its mention, and its profile is the Captain profile sheet (`openCaptainProfile`).

The `.agentCreated` body case stays as provenance, and `HausStoreMessageLoading` uses it to notice
an Agent the directory does not list yet and refetch. Transcript rows are hosted in
`UIHostingConfiguration` cells, which do not inherit the enclosing SwiftUI hierarchy's custom
environment values, so row-level actions travel as explicit closures through `MessageTimelineView`
and `TaskChatView` into the one shared `MessageTimelineRow`, never through `@Environment`.

The app deploys to iOS 18 and progressively adopts iOS 26 Liquid Glass for functional
chrome. System navigation and sheet controls inherit the platform treatment; custom menu, search,
and composer controls use native glass only on iOS 26 and retain an opaque semantic fallback on older
systems. Transcript rows, Task previews, Task metadata, sidebars, and settings groups stay opaque.
Glass is a navigation hierarchy, not a general content-card material.

Every touch answers. On iOS 26 a live glass surface owns its whole press response — fill, rim, and
the press-driven bloom — so nothing is ever drawn over glass: an overlaid stroke or shadow cannot
travel with a flexing shape, and every past radius or stranded-rim bug came from trying. Controls
that draw their own content instead of wearing glass — drawn circles, cards, list rows — take
`PressableButtonStyle`: compact controls scale toward the finger and full-width rows highlight,
because a row that shrinks reads as breakage. `.plain` on an interactive element is a defect, not a
neutral default. The chat transcript passes under the chrome at both ends — beneath the composer's
glass via a bottom safe-area inset, and beneath the `ChromeHeader` row via a top safe-area *bar* —
and dissolves toward the top so iOS 26 chrome stays legible over moving content.

That dissolve is product-owned: `transcriptTopDissolve` in `ChromeHeader.swift` masks the
transcript's rows out across the reserved top region, at roughly a seventh of their contrast behind
the chrome row and gone by the status bar. The system's `scrollEdgeEffectStyle` cannot do this job
for the transcript, because the transcript is not a SwiftUI scroll view: `TranscriptListView` wraps
a flipped `UITableView`, and the system effect derives its paint region from safe areas the flipped
table does not carry — enabling it washed the entire viewport, so the list hides both UIKit edge
effects explicitly. A mask keeps the one property the system effect was prized for: it dissolves
rows to transparency over the real backdrop, so dark mode needs no re-tuning. The ramp still runs
across `HausChrome.scrollEdgeRunway` below the chrome row — the runway is tuned so the first row
below the chrome stays fully crisp. `chromeBar` remains the one place that decides bar-versus-inset
for the chrome itself (`safeAreaBar` on iOS 26, a plain inset before it) and other scrolling
surfaces still earn the system effect through it.

Dissolving content is not enough on its own: a line of body text passing behind the clock, a
floating Chat title, or the chrome buttons stayed legible enough to read as two layers of text
colliding. Every top `chromeBar` therefore also sits on `ChromeScrollEdge`, the bar material solid
behind the status bar and the upper chrome row and feathering out across the runway, which is what
the system navigation bar does. It covers the Chat canvas and the Inbox alike, and the header still
floats rather than capping the screen with a hard edge.

The composer keeps the plain inset and a hard edge on purpose: the clearance it reserves is the
transcript's own scroll bound, so no sharp row ever reaches past it, and the rows that reach its
glass are already being refracted. `HausChrome.transcriptBottomRunway` is the breathing room the
transcript holds above that clearance — a scroll bound too, not composer padding — and it runs wider
than the inter-message rhythm because the composer's glass rim sits inside the region it reserves. The Task transcript wears the same mask under its header.

The composer floats: its inset reserves the resting pill, not the card a draft grows into.
`ComposerFloat` wraps the Chat and Task composers and reports their height less the card's growth
past the pill, which the card marks with two alignment guides (`floatsCardGrowth`), so the
reservation settles in the same layout pass as the card. A new line, a wrapped draft or the
attachment strip rises over the rows without moving them; the keyboard, an inline reply, the
mention card, the Work pill and the stopped notice still lift a resting transcript. Don't feed a
measured card height back through state instead: the transcript would see the grown inset a layout
pass before the correction. A composer taller than its room (a reply, a long draft and the mention
card over the keyboard on the Duo in landscape) is offered the room, and the mention card, its one
flexible part, shrinks. An overflowing composer kept layout from ever settling, the main thread
spinning in the hosting view's layout.

Every floating chrome control is one control. `GlassChromeButton` owns the 44-point circle, the
22-point app icon, and the glass or material treatment, and `ChromeHeader` owns the 56-point
chrome row that positions leading, centered, and trailing chrome. Its layout offers the center only
the width between equal side gutters, so a long title truncates instead of sliding under a chrome
button, and like a system navigation bar it stops growing with text size at the largest standard
size; the Chat title offers the Large Content Viewer past it. Call sites choose a glyph and a
label; they do not restyle the control or set their own geometry. The sidebar and the Chat canvas
both open with that same row, so a chrome button in either pane lands on one centerline. A
fixed-size chrome circle must not be placed in a system navigation bar, which compresses it into an
ellipse: a screen that wants the chrome circle supplies its own `ChromeHeader` and hides the
navigation bar, as the Chat shell root does with custom chrome (`ShellChrome`). Pushed screens keep the standard navigation bar with
its system back button and text actions.

The Chat's floating header (`ChatScreenHeader`, custom chrome) is a back circle, the identity, and
one menu circle at 16-point insets. The menu circle is `GlassChromeMenu`, the chrome circle's menu
form, wearing the same two-line glyph as the sidebar button; its items keep their icons in the
label color. A Captain chat stacks its identity after ChatGPT's agent chat
(`CaptainHeaderIdentity`): the Captain's 44-point mark centered on top, its name on a small glass
capsule overlapping the mark's foot, the whole still the button that opens details. The circles
sit on the row's top edge (`ChromeHeaderLayout.Sides.top`) so they center on the mark. The Captain
chat keeps this floating row under stock bars too, at every width: the system keeps Back, so there
is no back circle, and the menu circle replaces the system toolbar's actions. On the open screen,
which has no status bar above the detail column, the row keeps a 12 pt top margin. A Project's
glyph or a person's avatar leads the name inline instead, the circles on the row's centerline. Live
work hangs from the row's bottom edge, so it clears either identity. Because the Captain is named
at the top, a Captain DM's transcript leaves that Captain's bubbles without avatar or name
(`TranscriptStyle.namingOwner(false)`); another Captain speaking there is still labeled.

One navigation stack answers to one bar decision, and inside a sheet that is not a preference. A
stack whose root hides the bar and whose pushed screens show it lays the incoming screen out against
the pre-push top safe area: the pushed bar and its content drew a grabber-height too high for the
whole transition, then dropped into place a frame after it ended. The Chat shell survives the same
toggle only because a full-screen root's top inset does not change when the bar appears. A sheet's
stack therefore keeps the system bar on every screen, root included — the Settings root carries an
inline "Settings" title with a trailing close button, which lands on the same rail and centerline as
the back chevron of every screen it pushes.

App iconography is hugeicons stroke-rounded, the same family the App's React surfaces import, so the
two clients draw one vocabulary. It renders through the machinery the channel glyphs already used:
`hugeicon-paths.ts` converts a family's SVG elements to path data, `HausIcon` draws a name at a
point size, and `HugeiconGlyph` strokes or fills the normalized unit square. The two resources differ
only in family and in which names they ask for. `generate-ui-icon-paths.ts` reads the names the App
imports *and* the raw values of `HausIconName`, and fails if a name the phone asks for is not in
the family — without that check a typo renders an invisible icon. `ui-icons.json` is small enough to
decode on first use, unlike the 1.8 MiB channel catalog, so an icon never appears after its row has
drawn.

The Haus ghost is the brand mark, and the App owns its artwork. `HausGhostPaths` parses the App's
own `BODY_PATH` and `EYES_PATH` strings character for character through the same `SVGPathData`
reader the channel glyphs use, `HausGhostPalette` carries its colors and stop tables, and
`HausGhostCanvas` paints the faux-glass stack — halo, interior scatter, drifting color mesh, colored
rim, white dome, speculars, hairline edge, eyes — into a `Canvas`. `HausGhost` is the view, with the
App component's API: `fill` (`.solid` tints the body in the current foreground with the eyes punched
out even-odd; `.iridescent` is the glass), `animated`, `tempo`, and `size` as the rendered height.
It is drawn on the sign-in screen and in the opening frame the app holds while authentication
resolves. The launch screen carries a still render of that opening ghost
(`LaunchGhost` in `HausApp/Launch.xcassets`, light and dark, at the drift's first frame) on the same
system background, and the opening frame centres its ghost on the full screen as the launch screen
does, so launch hands off without a pop. Re-render the imageset if the mark or its palette changes. The retired `HausBrandMark` and its `HausMark` imageset are
gone — that asset was an older eyeless silhouette from a different viewBox.

Two things in the port are carried differently from the App's SVG, and only these two. SVG masks by
luminance and `Canvas` masks by compositing, so each mask is drawn into its own layer and punched
through with `destinationIn`, its gray ramp read as alpha. That is the same number the browser
arrives at for an opaque neutral ramp, so only the mechanism differs. And `feGaussianBlur`'s
`stdDeviation` is passed straight to `GraphicsContext.Filter.blur(radius:)`, which takes a standard
deviation too; every radius scales with the mark, so a 22-point row blurs by 22/204ths of what a
full-size mark does.

Only the three mesh blobs move, each on an elliptical loop stepped onto one shared 0.3-second grid
(`HausGhostDrift`) — 6s/5 steps, 8.4s/7 reversed, 4.8s/4, and `lively` scales the periods and the
grid together. The grid is the whole performance story: the blobs drift inside a Gaussian blur
nested in two masks and a clip, so what costs is the number of frames the mark redraws on, not how
many blobs moved in one. `TimelineView` ticks the canvas on exactly that grid and emits a single
entry when the drift is stopped, which it is under Reduce Motion and whenever the scene is not
active. Every offset is a pure function of elapsed seconds, so a pause freezes the mark where it
stands instead of snapping it back to the loop's start, and `HausGhostDriftClock` subtracts the
slept stretch so a resumed drift picks up the held frame.

SF Symbols stay wherever the system owns the grammar: inside `ContentUnavailableView`, `Menu` labels,
and `Label`, and for navigation backs, disclosure chevrons, picker chevrons, and selection
checkmarks. Those read as platform affordances rather than product iconography, and a custom glyph
among a system menu's own rows looks foreign. Two things an SF Symbol does for free that a path does
not: track the text baseline, and scale with Dynamic Type. `HausIcon` does neither, so every caller
hands it a box, and that box is what aligns it beside text.

A hugeicons name describes a shape, not a concept, and does not map onto an SF Symbol name — the
family numbers its arrows by form, so `ArrowUp01Icon` is a bare chevron and only `ArrowUp02Icon`
carries a shaft. Match a replacement by looking at it. The family also draws at a 1.5 stroke on its
24pt grid, which reads thinner than the medium-weight symbols it replaced, so call sites pass a
heavier weight; that weight is the knob to reach for when an icon looks faint.

On iOS 26 that circle is the system glass button style, which owns the press treatment end to end.
The control draws no rim or shadow of its own there: a hand-drawn edge does not travel with the
glass as it answers a touch, so a press left the stroke stranded inside the pressed shape and the
shadow pinned to the resting size. The style also owns its padding, so the label is inset by that
amount to land the drawn circle back on the shared diameter. The pre-26 fallback is
`.regularMaterial`, which has neither an edge nor a lift of its own, and still draws both.

A chrome button's shadow spills past the edges of whatever contains it. The sidebar's reveal clip
is a full-screen-height UIKit view, so the search and gear buttons' shadows have the whole screen
to spill into; do not reintroduce a SwiftUI `.mask()` on the sidebar, which rasterizes into a
buffer sized to the sidebar's resolved height and cut the search button's shadow at a hard line.

Dismiss controls follow one vocabulary. A form that creates or edits a draft uses Cancel plus a
confirming verb (Create, Save); an informational sheet with nothing to confirm — Search, Chat
details, Archived, and the Settings root alike — uses Done in the confirmation slot; and a pushed
screen uses the system back chevron rather than an explicit control.

There is no shell banner and no send status. A send is optimistic, as on the web: the row lands in
the transcript the moment the viewer sends, drawn exactly as the durable row that replaces it — no
caption, spinner, dimming, or "Sending" anywhere, including the row's accessibility label and its
attachments, which show their staged files and simply ignore taps until Server names them. The
only trace is behavior the web also withholds: no reactions, lift, or reply actions on a row Server
has not named. The send itself runs in the background. `chat.send` and `attachment.reserve` are
idempotent by nonce, so `IdempotentRetry` (HausTransport) replays them through transport failures
(timeouts, a dropped or absent connection, a 502/503/504) with 1s, 3s, and 8s waits before giving
up; anything Server actually answered fails at once. A slow Server therefore shows nothing at all.

A failure is told where it happened, the way iOS apps do it. A send that does not reach Server
after those retries stays in the transcript as the viewer's own optimistic row, at its sent
position, marked failed (iMessage's pattern): a red `exclamationmark.circle.fill` beside the row, a
red "Not sent" caption under it, and an error haptic. The composer clears on send either way, because
the content lives in the row. Tapping the row opens a confirmation dialog with Try Again and Delete
Message (`FailedSendControls`, routed through `FailedSendRoutes`, which the App installs at its root
because hosted rows have no environment); the row's accessibility element reads "Not sent" and
carries the same two actions. Try Again replays the original send — same content, target
(`PendingSendTarget`), and nonce, so a send that did land replays on Server rather than posting twice
— and Delete removes the local row and its staged files. A send Server refuses for leaving its
Project's lane (ADR 0067: `chat.send` answers `FORBIDDEN` with `data.chatLane.code`, such as
`MENTION_OUTSIDE_PROJECT` for an @mention of a Captain homed in another Project) is marked refused
instead: Server's message ("@tiny works in #ops, so it can't be @mentioned in #product…") reads under
"Not sent", in the dialog, and in the row's accessibility label. The state machine is
`OptimisticSendState` in HausModels (sending → failed or refused → sending on retry, single-flight;
only a failed or refused row can be deleted), pinned by `OptimisticSendStateTests`. Failed rows are app-local Store
state: they survive Chat switches within the session, never patch durable history, and are not
persisted across launches. The Store owns staged attachment files from the moment a send leaves the
composer and removes them after a confirmed send or a delete. The composer keeps its draft only
when nothing left it at all (no Server).

A page of history or replies the reader asked for that fails to load says so in place: the
transcript's load-older accessory turns into a quiet "Couldn't load earlier messages · Try Again" line
(`TranscriptLoadOlderButton`). Background work (tail reads, foreground refresh, stream reconciliation,
history refresh, Task refresh) logs instead: the header already speaks for connectivity.
Lost connectivity is header state, never a banner over the transcript (`ConnectionOutage`): once the
Server connection has been down for two seconds the Chat header's title, or a Task's navigation
subtitle, reads "Connecting…" until it returns, so a stream that drops and reconnects says nothing.
The Server connection is the Store's `isConnected`, which follows the live streams: the transport
retries transport failures inside a subscription, so an outage never ends the stream, and
`subscribe` reports each failed attempt or dropped stream (`onDisconnected`) and each reconnect
(`onConnected`) instead (`TRPCSubscriptionOutageTests`).
A file the composer could not stage is a native "Couldn’t Add Attachment" alert. The jump-to-message alert keeps its own failure state.

Search focuses its field as the sheet opens, so the keyboard is already up. Each result marks the
matched term in label ink and semibold, and a message whose match falls late starts its excerpt at a
word shortly before it, so the match lands inside the two visible lines. Opened from a Chat's header,
Search offers that Chat as a scope beside Everywhere, through `chat.search`'s own `chatId` filter;
a scoped search lists messages only. A message result opens its Chat and reveals the message through
the transcript's existing jump-and-flash path.

The shell is the stock tab bar (Home · Inbox · Tasks · Drive · Activity · Search, after the desktop
rail; Projects live in Home and Settings open as the router's `.settings` sheet); the drawer and the
unread Inbox page are gone. The Inbox tab is the Decisions Inbox (ADR 0066): its root is the list,
titled like every tab root, and `.decision` opens over it (`HausRoute.homeTab` is `.inbox`). The open
Decisions' count is the tab's badge: `Tab.badge` on the stock bar, and `HausTabBarItem.badge` on the
custom bar, which draws the same red count bubble centered on the drawn glyph's top-trailing corner
(`HausTabBarBadge.cornerOffset`, measured on the tray); zero hides it. The `haus://…/decisions` link shows
the Inbox tab at its root. Every Chat is a route pushed onto its tab's `NavigationStack`, so a
Chat switch mounts a fresh screen and no scroll offset or screen-local state crosses between Chats.
Anything that must survive a switch — the composer draft, the staged attachments and their
in-flight preparation, a pending message reveal — is owned by the Store per Server and destination
and reaches the screen as a binding or by reference. A page arriving for a Chat that was showing
nothing is that Chat's first paint and settles at the bottom without animation; only genuine
appends animate.

Which bars the shell draws is one decision, `ShellChrome` (`HausUI/Adaptive/ShellChrome.swift`):
stock wherever the system lays bars out vertically (`toolbarVerticalEdge` non-nil, iOS 27.1) or
the width is regular, custom otherwise. `ShellChromeScope` reads it from the environment while it
builds `AuthenticatedHausView`, so the first frame already draws the right bars, and it hands the
value down as `\.shellChrome`. Below iOS 27.1 bars are never vertical, so the size class alone
decides: an iPhone Plus or Pro Max on iOS 26 in landscape is regular width, splits, and gets stock
bars. An `onChange` reader set it a
frame late, and the Duo flashed `HausBottomChrome` at launch. Custom is the regular
iPhone: the system tab bar stays hidden, `HausBottomChrome` (icon tabs and the Ask anything field)
floats over the tabs at full size however they scroll, each stack's root clears it with a bottom
`safeAreaInset` (one on the `TabView` or outside the `NavigationStack` never reaches the root's
list), and a Chat hides the navigation bar under its floating `ChatScreenHeader`.
Stock is the iPhone Duo and regular width: every `Tab` carries a title and symbol (Search is
`role: .search`), the `TabView` draws its own bar — in the trailing rail
where bars are vertical — and there is no bottom chrome. The bar follows `HausRouter.showsTabBar`
(`ShellChrome.tabBar(showsTabBar:)`): it shows at a tab's root and beside a split selection, and
hides over a stacked push. The visibility is set on each tab's content, never on a pushed screen,
because on vertical bars a pushed screen's own `toolbarVisibility` never reaches the rail. A Back
to a stacked root (the stack's own Back, an edge swipe that commits, or `pop()`) writes the path
while the leaving screen is still on screen, so the router marks the tab `settlingStack` and keeps
the bar hidden until `StackPopSettler`, in the tab root, sees that screen slide off (or the
transition end) and calls `settleStack`. The leaving composer never passes under the rail or
`HausBottomChrome`, and a cancelled swipe writes nothing, so it holds nothing. Starting a
Task goes through `HausRouter.composeTask`: beside a split list it selects the New Task screen, and
stacked it presents the Ask anything sheet. With stock chrome Home gets a compose button for it; the Tasks `+`, the rails' compose and Search's
New task action call it too. A Chat keeps the system navigation bar, with the system's Back; for a
Project or a person `ChatScreenHeader` keeps the identity and live work leading in the column, and
`ChatHeaderToolbar` puts Files (a Project) and More in one system toolbar group, with Search in Chat
inside More. A Captain chat keeps its stacked identity and menu circle instead (above). Every Chat
and Task header sits in `chromeBar`, the same soft dissolve at every width, never an opaque band. The
system's bars stand in the leading or trailing safe area, so the Chat route and both transcripts
(Chat and Task) ignore only the vertical safe area there (`ShellChrome.transcriptIgnoredEdges`) and
end at the rail. Padding cannot do this: a descendant's `ignoresSafeArea()` still runs past an
ancestor's padding to the container's safe-area edge, which pushed the flipped table under the
rail and, in the split's detail column, past its leading edge.

At regular width every tab is list | detail (`AdaptiveSplitView`, `HausRouter.panes`). The bottom of
a tab's stack is the selection in the detail column and the rest stacks over it, so folding and
unfolding never rewrite a stack: compact draws the same path as a push stack over the tab's root.
`HausRouter.selects` decides what replaces the selection instead of stacking: a conversation or the
New Task screen (`.newTask`) on every tab, a Decision in the Inbox, and a file (`.driveFile`) in Drive. A
tab with nothing selected shows nothing yet (`HausTab.emptySelection` is nil). Settings is not a tab:
it is a sheet (`HausSheet.settings`) opened from the viewer's avatar in Home's header, with its
screens pushed on `router.settingsPath`, and the Captain profile is its own sheet
(`HausSheet.captainProfile`). Search holds every route but
settings: at regular width its hits open `.inside` and replace the selection, scrolled to the match
and banded through the router's `reveal` (the same jump-and-flash path as a reference), while
compact Search still opens hits `.outside` in their own tab, and an outside open never lands in
Search. Each list, Home's included, and every rail marks the row the detail shows with `listSelection`
(`HausUI/Adaptive`), the desktop sidebar's current row: the label color at 7% (12% dark) on 12 pt continuous
corners, never an accent fill. It sets `\.isListRowSelected`, so a dense row's label turns medium.

The list column draws on the canvas tint and the detail on `systemBackground`, with a 0.5 pt `separator` rule
between them (and on the rail's trailing edge). With nothing selected the detail is `EmptyDetail`: blank while the
tab's list loads, then a 28 pt solid ghost over one 13 pt line saying what goes there.

The list column has three states (`ListColumn`, HausModels): full, a 52 pt rail, or hidden.
`AdaptiveSplitView` takes the state as a binding. The system never draws its column narrower than
about 280 pt on the Duo's inner display, whatever `navigationSplitViewColumnWidth` asks, so the
system column holds only the full list (`.all`); for the rail and hidden it is `.detailOnly`, and
the rail is Haus content leading the whole split in an `HStack`. It stays outside the split
because the detail column's bar spans the column, and a pushed screen's Back would land over a
rail inside it. The full list has one fixed width (`ListColumnLayout.fullWidth`, 330 pt, or the fold's leading edge
when half open), so the system never resizes it and its rows never reflow under a drag.

`ListColumnHandle` moves between the states. It draws nothing at rest: a 24 pt touch area centered on the
column's trailing edge, laid over the whole split, whose `DragGesture(minimumDistance: 0)` takes the
finger on touch-down. The list's scroll view and the system's column drag sit under it and never see a
touch that lands there. The column changes state the moment the edge crosses a snap width
(`ListColumnDrag` over `ListColumnLayout.released`: under 200 pt the rail, under 40 pt hidden, 8 pt of
hysteresis; a tab without a rail hides under 200 pt). Each state draws at its own width, so nothing
squeezes. Between states, a canvas panel runs from the column's edge to the finger, with a hairline at
the finger, and covers or uncovers the list at its own layout. The rail fades in or out, and each
crossing plays a selection haptic. While a drag runs, the split changes with animations disabled, so
the system never slides the column off its leading edge. Letting go keeps the state shown and springs
the panel back to the edge. The touch area carries VoiceOver actions for each state. The system
sidebar button is removed everywhere: Haus alone moves the column.

Search has no rail: its column is full where another tab would draw the rail. Each tab's rail is `ListRail` over groups
of `ListRailItem`s that `ListRails` builds from what its list already draws, each opening a
`ListRailTarget` (a Captain's DM, a Chat, or a settings screen). The rail is 52 pt, docked full height. Every mark
sits in a 36 pt tile, 42 pt apart, with a 44 pt touch area; a 20 pt hairline with 8 pt clear either side
separates the groups, and a long rail scrolls with its ends fading out, so the keyboard shortens it
without slicing a mark and the ghost stays above the keyboard. Captains lead every rail, beside a Task
too, so they keep one place:
- Home and Projects: the Captains as their 28 pt avatars (Home's working badge), then the Projects as
  17 pt monochrome glyphs (`ChannelMonochromeGlyph`), muted and ink when selected, `#all` first and
  the rest in the Server's order, as every Project list orders them (`projectRows`).
- Tasks: the same Captains and Projects, with a 7 pt dot on each that owns an open Task in the list's
  view, in the accent while one works (`ListRailActivity`).

Unread is a 7 pt accent dot. Long press shows a menu with the name, and pointer hover shows a tooltip.
Compose (17 pt `square.and.pencil`) sits in the top 48 pt band, centered on the bars' line
(`HausDensity.railBandTop`), and opens the New Task screen. The Haus ghost at the bottom is the Show list button, and it makes
the same choice as a drag (`\.revealListColumn`, set on the rail by the split), so beside a Task it
moves only that Task's column. With the full list beside a Task, the split tells its detail
(`\.listColumnIsFull`) and `TaskModePanes` splits the rest evenly instead of meeting at a book fold
the column no longer spans; half open like a book the list stays aside beside a Task
(`ListColumnLayout.pinsTaskModeAside`), so the panes keep the fold's clearance. The selected mark
gets `listSelection`'s fill. The state is
remembered per Server and per tab by `ListColumnPreference` (HausAppModel), owned by `ServerLifecycle`
beside the launch snapshots: app-local presentation state in `UserDefaults` per signed-in user, cleared
on membership loss and sign-out. Each tab owns its column, so hiding Search's list leaves Home's rail
alone and Search, which has no rail, never inherits one. Compact layouts never read it, so folding
leaves it alone and unfolding restores it. When the system's split column drifts from the column Haus
shows (its own visibility write, or the full list still on screen behind the rail), the split remounts
from Haus's state once for that column (`SplitColumnSync`). A rail keeps each mark where it first drew
it while it shows (`RailOrder`), so a send that reorders the list never moves a mark under the finger.
A Task selected on a rail marks its Project.

Home is the desktop sidebar at every width, section for section (`HomeSidebarSections`, `HomeSidebar`
in HausAppModel, after `capy-shell/sidebar-layout.ts` and `captain-groups.ts`); there is no Recent.
Each section label folds what it heads (`HomeSectionLabel`: the muted name and a chevron that turns
when folded, for the session). The header's "+" menu (`HomeNewMenu`, after the desktop sidebar's New
menu) holds New Captain for someone who can add one and New project, then Archived projects.
- **Projects** first, with no label (`#all` first, then every other Channel in the Chat list's order).
- **Captains**, its label's `…` holding New folder. Every Captain is a row (`CaptainRow`, the
  `DenseListRow` anatomy in the list column, after `captain-rows.tsx`): its avatar, its name, and,
  while it works, three dots hopping in a wave at the row's end (`WorkingDots`, after desktop's
  `WorkingDots`; still under Reduce Motion). Loose Captains come first, then each of the viewer's
  folders (`captainFolder.list`, creation order) as a regular-weight label over its rows. There are no
  pins (ADR 0067 removed `agent.pins`) and no reordering: desktop keeps a per-device drag order for
  Captains and Projects, and the iPhone keeps the Server's order for both. A folder's fold is kept in
  `UserDefaults` per Server and folder (`CaptainFolderFold`); its long press offers Rename and Delete
  folder. A row's long press offers Move to folder (every folder with the current one ticked, New
  folder…, Remove from folder), then Profile (`\.openCaptainProfile`), Automations, and Stop. New
  folder and Rename ask for the name in an alert. Folder writes land the Server's whole list
  (`CaptainOrganizationModel`); a refusal is logged. A Captain
  row, a Project row, and a Task row (here and in the Tasks tab) long-press into a peek of the
  chat it opens (ChatGPT's; `Sources/HausUI/Peek/`): `RowPeekHub` owns one
  `UIContextMenuInteraction` per host cell, its preview is `ChatPeekView` — the chat's last
  messages, read-only, pinned to the foot in that chat's bubbles, loaded from the Server when not
  yet held (`HausStore.chatPeekSource`) — and the row's items sit below as a `UIMenu`, destructive
  last in red. Tapping the preview opens the chat. A folder label keeps a plain menu.
- **Tasks** (active ones, newest first) and **People** (DMs with a person), shown only when they hold
  anything.

Home's rail lists the Captains, then the Projects in that order.

On a phone every Home row is one line of one shape (`HomeListRow`, sized by `HomeListMetrics`): a
44 pt row, a 26 pt mark (a Task's ring 24 pt, since a ring reads larger than a tile), 12 pt to a
17 pt title, so titles line up across the sections; every size grows with Dynamic Type and each
mark's corner comes from its box. The trailing edge is rigid columns: the unread dot's 9 pt slot at
the margin, reserved even with no dot, then a time slot as wide as the widest relative time
("59m", "23h", "now") with the time right-aligned and reserved on rows with no time, then each
kind's meta. A Project's meta is its open Task count (a dashed ring and the number, nothing at
zero); a Task's is its Captain's 20 pt avatar, its state in the ring alone; a Captain's is its
working dots; a person's is "DM". A section label's `…` sits with its glyph's trailing edge on the
dot slot's. Section labels sit 20 pt below the section before and directly on their first row.

In the list column under stock bars (`\.isListColumn`, set by `AdaptiveSplitView`), each list's
header is its title leading and exactly one button. `hausScreenTitle` puts a 20 pt semibold title
(`densePageTitle`) in the toolbar's leading slot with an empty principal, so it never centers and never
jumps when the list scrolls, as the system's large title did. The header button is `ColumnHeaderButton`:
a plain 17 pt glyph in a 32 pt box with a 44 pt touch area and no glass. Tasks keeps New task, and Search keeps its own field with no bar. Home has no title:
`homeHeader` leads with the Haus ghost (21 pt, iridescent, drifting `lively` while any Captain works),
as the web sidebar's titlebar strip does, and its button is compose. On every width Home's header ends
with the viewer's 28 pt avatar (`HomeViewerToolbarItem`, no glass, 44 pt to tap), which opens the
Settings sheet (`router.openSettings()`), as the desktop rail's avatar menu does; New Captain lives in
the Captains label's `…`. Every other tab root but Search (Inbox, Tasks, Drive, Activity) ends its
header with the same avatar (`ViewerToolbarItem`). On the Duo's outer display (stock bars, stacked)
titles keep the 17 pt phone title but lead the bar instead of centering. With custom chrome the title
stays the centered 17 pt title. A Task chat's identity leads the column under stock bars, as a Chat's
does, drawn in the content's own `chromeBar` (`TaskChatTitleBar`) rather than the system toolbar, so it
slides with the screen on Back; with custom chrome it stays centered in the toolbar. The Tasks tab's
glyph is `checklist` everywhere (tab bar, rail, Search's Go to Tasks).

The list column draws at the dense scale wherever `\.isDenseList` holds (the list column under stock
bars), with the desktop sidebar's anatomy (`apps/website/src/features/capy-shell`) at touch sizes
(`HausDensity`, `DenseListRow`, `ListRowInsets.swift`):
- Rows: a 24 pt mark, 12 pt to a 14 pt label (medium when unread or selected), a 6 pt unread dot in a
  16 pt slot; 32 pt one-line and 50 pt two-line, touching, the fill 12 pt in from the column with the
  mark 4 pt inside it. A tap anywhere across the row, out to the column's edges, opens it. Home's sections and the Projects tab are one line, as the sidebar is: a
  Project leads with its colored `ChannelIconBox`, a Task with its 18 pt disc, matching the web
  sidebar's Task row. A Project wears that same tinted tile at every width, in Search too, and #all
  its hash tile. The Tasks tab keeps one layout at every width: the Task's code in muted monospace
  before its title, a 13 pt subtitle of Project, model and age, the unread dot trailing. Search keeps
  its 13 pt subtitle.
- Section labels: 14 pt medium in the muted ink, 28 pt tall, 18 pt below the section before and 4 pt
  over their rows; Home drops the Tasks count, as the sidebar does.
- Filter chips: 30 pt, flat (the label at 10% with a 0.5 pt edge when selected, the tertiary fill when
  not), 13 pt, 6 pt apart, with a 16 pt trailing fade under any stock bars. Search's field is 36 pt, flat
  on the secondary fill with 10 pt corners and a Cancel beside it while in use.
- You: the hub's groups lose their cards, separators and chevrons and draw as plain rows (17 pt glyphs).

The New Task screen (`NewTaskScreen`, route `.newTask`) is the split's way to start a Task: an empty
transcript with the Ask anything chips and the "Start a Task" composer in
the bottom safe-area inset, so the system lifts them with the keyboard. At regular width it is the
desktop App's Home composer instead (`AskAnythingComposer.brief()`), under a leading 20 pt "New Task"
title: one column at most 576 pt wide set a little above the pane's middle, the Project as an inline
select (mark, name, chevron, no capsule) over `NewTaskPromptCard`, a 16 pt card at least 112 pt tall
whose toolbar holds the Machine and model inline selects and Start. It and the sheet draw the
same `AskAnythingComposer` over one draft (`AskAnythingDraft`, owned by `AuthenticatedHausView`), so
leaving either keeps the text and picks, and both start through `AskAnythingPlan` and `task.start`.
A start from the screen replaces it with the Task chat in the tab that held it
(`HausRouter.openStartedTask`); the sheet's start opens the Task as from outside. Selecting a row
leaves the screen. Folded, it stays on the tab's stack and Back pops it.

Task mode: a Task's preview card opens through `InAppReferenceRoutes.openTaskCard`, which calls
`HausRouter.open(_:from: .taskCard)`. That pushes the `.task` route over the conversation on top
instead of replacing the selection, and in a split a Task already beside that conversation gives
way to the new one. A Task from the Tasks list, a `task://` reference or a push still opens the old
way. `TabPanes.split` carries a `side` route: a `.task` directly over a `.captain`, `.dm` or
`.channel` (`HausRouter.sidePane(in:)`). It is still the top of the stack, so compact draws it
pushed full screen and folding changes nothing. `closeSidePane`, any write of the conversation's
own stack (`setSplitStack`), and an inside open of a route that stacks (Work, a file or pull
request link) drop it; the route then stacks over the conversation. The Task pane's Files open a
file in a router sheet (`HausSheet.driveFile`) instead, so both panes stay. The pane is blank
until the Task's record loads (`TaskPaneAgent`), and a closing pane leaves from the frame it had
open (`TaskModePanes.placements`). With a side route, `AdaptiveSplitView(besideTask:)` shows the
rail, or hides the column on Search, which has no rail, through `TaskModeColumn`. It never writes
the stored `ListColumn`, so closing the Task brings back the column the tab had. A drag while the
Task is open moves only that Task's column. `TaskModeSplit` places the detail column's panes with
one `Layout`, the conversation's `NavigationStack` always the first subview, so opening the Task,
turning the Duo or half opening it never remounts it. `TaskModePanes` decides the frames from
`Fold` (`HausUI/Adaptive/Fold.swift`): the division region in the column's own coordinates, read by
`FoldReader` through `reservedRegions(kind: .division, options: .includeInactive)`, so a layout
knows where the fold is fully open too. A fold running top to bottom puts the Task beside the
conversation, one running across (inner portrait) puts it below; fully open they meet at the
fold's midline, half open (the region active) each keeps 28 pt off it, and with no region they
split evenly side by side. A horizontal fold keeps the split when the keyboard shortens the column
past it, leaving the Task pane under the keyboard. The Task pane's hairline follows the edge it
shares (`\.taskPaneEdge`). A conversation alone keeps to the larger side of an active book fold
(`Fold.clearSide`). `ArrangementView` is not used. The conversation directly under the Task
(`HausRouter.besideTask(of:in:)`) gets two things:
- `besideTaskID`: its composer sends through `ComposerDraftStore.target`, which is the Task's own
  draft (`.task(id)`, `chat.send` to the Task's chat, steer by default) until the chip's × calls
  `release`. Opening the card again calls `aim` and brings the chip back. The chip and an inline
  reply never share the composer: Reply calls `release`, and the chip coming back drops the reply
  (`ChatScreenView+Reply.swift`). The chip follows the plus (`ComposerLeadingControls`); at regular
  width that is always the card's bottom tier, so the field keeps the whole top row.
- `taskModeChrome`: its bar shows only the Task's More menu (`TaskChatMenu`), and
  `\.chatHeaderYieldsToolbar` drops the conversation's own items. There is no Stop, as on the web
  App; interrupting is a later delivery choice in the composer.

Half open like a book with no Task, `AdaptiveSplitView` reads the fold over the whole split and
gives the full list the width up to it (`ListColumnLayout.foldedWidth`, the column's fixed width
while folded), pads the list's rows 28 pt off it, removes the edge's touch area,
and shows the full list whatever the stored `ListColumn` says, without writing it. Opening again
returns the column to `ListColumnLayout.fullWidth`. The system's own visibility writes are refused
and the split redrawn, so they never move the column. Custom chrome
keeps clear of a fold running across it: the rail's marks scroll above it with the ghost below
(`ListRailFold`), and the edge's touch area keeps to the larger side
(`ListColumnLayout.handleSpan`). The composer, chip, jump pills and Task pane controls sit inside
panes that already keep clear. Bars are the system's.

A fold or unfold flips `router.layout`, and every tab moves between its stack and its split, which
mounts its screens afresh. `PoseCarry` (HausUI) carries what they held: the shell calls `carry()`
just before the layout changes, while the old screens are still mounted, and each new screen takes
its value back under a `PoseKey`. Keys are scoped by tab and route (`poseScope`, set by
`adaptiveStack`, `routeDestination` and the Task pane), the same in a stack and a split; views
outside a tab, such as a router sheet's, carry nothing because they never remount.
`carriesAcrossPoses` carries a value through `onAppear`/`onDisappear`: the turn details sheet
(`HeaderEngagement` and the Task pane's Activity share the name, so a Task pane's sheet reopens over
the Task chat on the outer display), the message lift, the model sheet, the reply being composed,
the Task pane's segment, the Projects filter, and the Search query and scope. Composer focus is
keyed by draft (`\.composerPoseKey`), not by screen, so a chip composer's keyboard lands on the Task
chat, which writes the same `.task(id)` draft. A screen whose key changes while mounted (a composer
gaining a Task's chip) moves its registration, and whatever no screen took is dropped as soon as the
reader navigates (`settle`), so a later open never inherits a fold's focus or sheet. Each
transcript's coordinator notes its resting anchor when a scroll settles (`TranscriptListView+Pose`,
nil at the newest edge), so `carry()` touches no UIKit layout, and resumes a carried one once the
table has a height and the item, unless the reader touches it first or a reveal wins. Only the
stack on screen writes a tab's path: a compact stack torn down after the Duo opened writes nothing
(`setStackPath`), as a split's already did (`setSplitStack`). SwiftUI pops the compact stack during
the scene's move to the outer display when a Task sat beside its conversation
(`NavigationColumnState.pop`, run in the window's rotation), before the stack's top screen has
appeared. Pinning the split to the regular size class did not stop it. The router's refusal is the
bounded workaround: until a rebuilt stack's top screen appears (`stackAppeared`, from the
destination's `onAppear`)
or the router replaces the tab's path itself (`open`, `showRoot`, `setPath`), it refuses a write
that drops more than one route, once per fold, and bumps
`stackRevision`, which the stack reads so it redraws from the router's path. Back pops one screen
and is always taken. Each refusal logs one fault under `chat.haus.ios` / `pose`; remove the
workaround once that fault stops firing on a newer iOS.

Haus alone moves the list column. The system writes the split's column visibility on its own (turning
the Duo to portrait hid the list, and that write used to be stored as the reader's choice), so the
visibility binding refuses every system write and redraws. The system sidebar button is removed
everywhere: its place in the detail column's bar is covered by the conversation's own stack, so with
bars horizontal a hidden list could not come back. A hidden column's detail shows Haus's own Show
list instead (`\.revealListColumn`, `showListButton`). The Chat composer clears whichever reaches
higher, the keyboard or the screen's bottom inset (`ChatComposerInset`), because with bars horizontal
at regular width the system tab bar floats inside that inset and the keyboard reader does not know it.

Conversations ask for `.toolbarVerticalCompressionBehavior(.prefersToolbarItems)`
(`keepsToolbarItemsWhileTyping`): with the keyboard up the rail runs short, and Call, Files and the
Task's More act on what is being typed while the tab bar can wait. `KeyboardInsetSample` measures
from the reading view's own bottom and only the part of the home-indicator inset it reaches, so a
conversation ending at a fold above the keyboard keeps its composer where it is. At regular width
the mention card stays list-column wide (330 pt) at the composer's leading edge, on the flat
surface at the large radius, at most 180 pt tall.

At regular width (`\.isDenseDetail`, the horizontal size class) the detail side draws at the dense
scale in `HausDensity` (`HausUI/Kit/HausDensity.swift`); compact iPhones and the Duo's outer display
keep the phone look. The structure and treatments follow the desktop App (`apps/website/src/features/chats`,
`tasks/preview`, `capy-shell/home-composer.tsx`); the Duo visual spec sets the sizes. Every transcript but a Task's is
`TranscriptStyle.bubbles` (`atWidth(isDense:)` is set by `MessageTimelineView` and `TaskChatView` because table
cells don't inherit the environment), the desktop bubble transcript: Captains at the start with a 30 pt avatar
on the first line and the name in the Captain's ink, people at the end. A Captain's chat
(`owned(by:tint:)`) fills the reader's bubble with that Captain's colour (`TranscriptTint.selfFill`, ink
picked from its OKLab lightness) and peers' with a 16% wash of it; other chats use the neutral fill. A
bubble is 75% of the row at most 672 pt, and its corner is its padding plus half a line
(`TranscriptBubbleMetrics.radius`, a `ScaledMetric`, so it tracks Dynamic Type). An author's run within
five minutes on one day stacks 4 pt apart; runs are 22 pt apart. A new day opens with a neutral capsule chip
between hairlines (`TranscriptDayDivider`). A human DM names no peers. A Task chat is
`TranscriptStyle.assistant.owned(by:)`: the Task's agent writes prose, everyone else bubbles, and each run
hangs its work where desktop's `task-run-placement.ts` puts it (`TaskRunPlacement`, `TaskWorkStretchRow`):
each stretch between replies collapses to one muted line above the reply it led to, "Worked for 8m · read 1
file, edited 2 files, ran 3 commands" (`TaskWorkSummary`, desktop's `work-summary.ts`; "Failed after" and
"Stopped after" for a settled ending, the running tool's present tense while live), and the live run's
stretch trails the transcript. Quiet stretches draw nothing. A stretch folds open to its steps, each with
its kind's SF Symbol; a thought reads its `**Title**` and folds open to its prose, and a command or result
to monospaced text. Settled runs read the run outline; opening one reads its execution journal for detail.
The live run is `task.get`'s `activeRunId`, as desktop reads it. While it works the composer's send
becomes Stop (`ComposerStop`, desktop's `composer-send-action.ts`): a typed draft still sends, and Stop
calls `agent.stop` for the Task's agent. An inline reply quotes its parent
above the bubble (`TranscriptReplyQuote`: "You replied to Blippy" and two lines of the parent). mark. Mentions keep the desktop reference look: the mark, the label in its kind's ink
(a Captain in accent, a person in ink), Medium, and the dotted rule. The row sets `\.denseTranscript`,
which the cards under it read, all on the desktop's nested surface (`DenseCardSurface`: the card fill
with a hairline): the Task card (`TaskPreviewCompactLabel`) is the desktop `TaskPreviewBlock`, the disc
and title, then "N messages" (nothing at zero), unread in accent and a chevron, then the latest replies
one line each, and one 44 pt row when there are none; a page card is 46 pt with a 28 pt tile and
"Page" or "Page · name" under its title; a file card is 46 pt with a 28 pt tile. A Project's or
person's Chat header is a 48 pt row: the 20 pt mark and the 15 pt semibold title leading, in the same
`chromeBar` dissolve as every other header. Its toolbar says what it does: Files is `tray.full`. The composer
(`ComposerMetrics.dense`) rests at 44 pt with 16 pt corners, 12 pt in from the pane, on a flat card
at 96% over the canvas with a hairline edge (`ComposerFlatSurface`) over a 28 pt fade into the canvas
(`composerScrim`); its text is 14.5 pt up to five lines, and send is a 28 pt circle in a 36 × 44 pt
touch area. Beside a Task the composer is always the two-tier card and keeps that card's height clear
of the newest row, so the field has the top row and the Task chip takes the bottom tier at its full
title, capped before send (`ComposerControlLayout` proposes the leading controls the width left of
send).

`TaskPaneView` has no composer. Its 48 pt header holds the 16 pt title (two lines at most) and a plain
Close (`closeSidePane`). Under it sit the Task's Details (`TaskDetailsSection`, desktop
`task-facts.tsx`): Started by (the origin author and place from `taskStartedBy(taskID:)`, a button to
the origin message; with no origin the creator alone), Status (the activity, or Archived), Machine (with
its health when not healthy) and Model, as flat `CellRow` values with no activity chip. Then come the
desktop agent panel's tabs: Activity | Files on a transparent strip, the
shown tab on the default fill in a 28 pt rounded rectangle (`TaskPaneTabStrip`). Settled turns are
42 pt nested-surface rows (`TurnEarlierRows`, `\.denseTurnRows`).
Activity is `TurnDetailsCaptainSection` for the Task's agent, read through the turn details source
(`agent.turns`, live runs from `agent.onActivity`); a turn or step opens the turn details sheet.
Files is `artifact.list` with `creator: {agent: task.agentId}` and `recursive`, the files the
Task's agent created, drawn as `DriveFileRows`. A row opens `.driveFile` on top of the stack. The
Task is then no longer directly over its conversation, so it draws as a pushed screen under the file,
and Back returns to Task mode.

Both transcripts — the Chat timeline and a Task's messages — sit on `TranscriptListView`, the
flipped-table substrate in `HausUI/Platform`: a `UITableView` scaled by `-1` vertically, each
cell's `contentView` scaled back, data reversed so the newest item is row zero. This is the
mechanism production chat clients use instead of SwiftUI's scroll-position primitives, and it was
adopted after those primitives lost three device regressions in a row. SwiftUI's
`defaultScrollAnchor(.bottom)` + `ScrollPosition(edge:)` resolve the bottom against numbers that
are still moving on a first layout — `LazyVStack`'s estimated content height and the anchor's
inflated top inset — and every corrective assertion re-enters the same moving layout: the
transcript stranded blank until dragged, strobed at frame rate while a rescue fought the
estimation, and stranded again when the rescue was deferred and retried. Inversion removes the
contract those heuristics were compensating for: the resting state is the scroll view's own clamped
origin (`contentOffset == -contentInset.top`), so a stranded viewport is unrepresentable, a first
page lands settled with no assertion, measurement error is pushed to the far (visually top) end
where it is invisible, history prepends grow the table beyond the viewport without moving it, and a
transcript shorter than the screen sits on the composer because rows stack from the table's origin.
A growing bottom inset — the keyboard rising, an inline reply arriving — lifts a resting viewport
with the newest message still visible, which is the keyboard behavior the product wants, for free.

What remains above the substrate is intent, not position management. `TranscriptListUpdate`
classifies each snapshot change exactly (refresh, append, prepend, reset — pinned in
`TranscriptListUpdateTests`), `MessageTimelineTailScroll` still decides what an
append may do to the viewport, and reveals arrive as one-shot `TranscriptReveal` tokens. A
viewer's own send eases in whole (`animateToNewest`), once: when the send is confirmed and its
optimistic row hands over to the durable row under a new id, that tail insertion replaces a row rather
than adding one (`TranscriptListUpdate.replacedTailCount`), so nothing is staged again and a travel
already in flight finishes; staging it replayed the send from one row lower, which in a short
transcript hid the reply. Anyone else's reply arriving while the
reader is at the tail is followed from its top (`followNewest`): once it is taller than the
viewport its top is held just below the header as it streams in, the way Claude reads a long
answer, until a drag, a reveal, or a newer item ends the hold. A reader who scrolled up is never
moved: the update's anchor is held, and every later content-size change — a long row arriving
below them and sizing itself a moment after the update — re-applies it until anything else moves
the viewport (`TranscriptListView+AnchorHold`).

An update costs what it changes. The screens memoize their row items per page
(`MessageTimelineProjection`, `TaskTranscriptProjection`), so the body that runs on every frame of
a drawer pan or keyboard rise hands the list the same array storage and the list's comparison is an
identity check. A visible row is re-hosted and re-measured (`reconfigureRows`) only when its item
changed — which is how a row that grew in place, a streamed reply, gets its new height — or when
`rowRevision`, everything rows read beyond their item (a press tint, a registry's revision, history
load state), changed. An inset-only update re-hosts nothing; `TranscriptListBehaviorTests` pins it. The list
passes the previous snapshot to append policy, so a Task's first fetched page settles immediately
rather than animating through history.

Whether the newest item is on screen — the answer behind the scroll-to-latest chevron — is published
only from settled geometry. A landing transcript passes through intermediate offsets inside one
runloop turn: an inset grows before the resting offset is reapplied, an append jumps the viewport
before releasing it toward rest. Every trigger therefore coalesces into a single deferred reading per
turn, taken after that turn's geometry stands, and deduped against the coordinator's own last report
rather than the SwiftUI binding — the binding write is asynchronous, so a second reading in the same
turn would compare against a value the first has not delivered and swallow its own correction. A
programmatic settle reports its destination, not the offsets it is travelling through, and the rule
itself is `TranscriptNearNewest`, pure so the UIKit path and its tests share one definition. That
destination is the coordinator's own answer too: while a settle is in flight the transcript counts
as showing its newest item, so an inset write landing mid-travel re-rests the viewport and an
append still animates rather than reading the offset it is passing through as scrolled away. The
travel is the coordinator's own (`TranscriptSettleTravel`, stepped by a display link in
`TranscriptListView+SettleTravel`): each frame writes the real `contentOffset`, so the table lays
out every row the viewport passes over — a `UIView.animate` block on `contentOffset` writes the
destination immediately and leaves everything travelled through blank. The travel holds a distance
from home, not a destination, and reads home live each frame, so a home that moves mid-flight
carries the travel with it. UIKit's `setContentOffset(_:animated:)` travelled to a destination fixed
at its start, and a send moves home under it: an attachment send drops the composer's strip a frame
before the Store's row arrives, its glass keeps collapsing for several frames, and Server confirms
the row under a new id mid-flight. Snapping to each new rest threw the transcript about two messages
away and eased it back. So a resting transcript eases down when the bottom inset shrinks (it still
lifts at once when the inset grows), an append stages from where the previous newest row stood
before the update rather than against the new rest, and while a travel starts past the newest edge
the table's inset is held open to it so UIKit has nothing to clamp; it closes as the travel arrives.
Each settle holds a single-use `SettleTicket`, closed by the travel arriving home or by a drag,
which orphans it. `TranscriptListBehaviorTests.testAttachmentSendMovesTheTranscriptAsOneMotion`
pins the attachment-send motion.

The flip has known UIKit seams, all owned inside `TranscriptListView`: the system scroll edge effects are
hidden (they compute their region from safe areas the flipped table lacks and wash the viewport —
the dissolve is `transcriptTopDissolve`), the opening entrance runs as a UIKit animation because a
SwiftUI opacity animation over a platform view can freeze mid-flight, hosting-configuration cells
carry `minSize` zero so continuation rows keep their tight rhythm, and a row's long press is the
table's own `UILongPressGestureRecognizer` rather than a context menu, because a context-menu lift
of a flipped cell renders upside down; the screen answers it with the message lift.

An inline reply in a Channel or DM leads its identity block with one quiet parent line: an elbow
in the avatar rail curving toward the parent author's small avatar, name, and a one-line excerpt,
with no card, bar, or icon. The whole line jumps to the parent.
`TranscriptRowGrouping` also opens each calendar day with a quiet divider (`TranscriptDayDivider`:
Today, Yesterday, a weekday within the week, then the date) and never lets an identity block run
across one; a Task places the same divider between its messages as items of its own. Row timestamps
stay times of day.
`TranscriptRowGrouping` owns the App's `markRepeatedReplyReferences` rule: a reply from the same
author to the same parent as the row above skips the line and joins that row's block, so an
acknowledgment and its follow-up read as one answer. A shown reference always opens a new identity
block, and a plain message never joins a reply's block. The composer states the pending target inside
its own opaque card, as the desktop composer does: "Replying to **Name**" over a one-line quote of the
message, with a cancel control. The card holds its two tiers while a reply leads it and the transcript
reserves that height, so the reply never sits over message text. It lets go of the reply the moment it is sent —
the reply is already in the transcript — taking it back only when nothing left the composer.

There are no Workers or cloud agent hand-off ([ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)):
parallel work is a Task, and the phone shows it as one.

There are no Threads ([ADR 0053](../adr/0053-channels-and-tasks-are-the-only-places.md)): a side
conversation is inline replies in its Channel or DM, and work lives in Tasks. A message row offers no
way into a side conversation and the lift's only reply action is the inline **Reply**.

A claim is the Agent's lock on a message, not a place, so a message states its claim with one quiet
`MessageClaimMark` under its cards (`Claim #N · status` beside a status disc), in a Chat or a Task.
Chat honors the App's own claim visibility rule (`ClaimVisibility.visibleInChat` in `HausModels`): a
claim an Agent made for itself states nothing unless the reader asked for it, and a claim a human
composed or converted always states itself. The preference is per device, like appearance —
`@AppStorage` under the App's own `haus.chat.showClaims` key — and Settings → Preferences → **Show
claims in chat** is the switch. A stopped claim opened from an Agent profile opens its message in the
Channel or DM that numbers it (`claim.chatID`, revealing `claim.messageID`).

A Task is an agent session with its own chat ([ADR 0062](../adr/0062-tasks-are-agent-sessions-issues-are-the-backlog.md)):
a title, an 8-character short id, active or archived (`archivedAt`), and an activity (`working`,
`waiting`, `idle`, `failed`, plus the reader's `followed`). `TaskRecord` decodes `taskSchema` strictly, and
`TaskActivityStatus` names the activity with the web App's words (Working, Waiting, Failed, Idle); `TaskDiscState` adds Archived, and `TaskActivityDisc` draws it. A Task has no state,
priority, labels, assignee, due day, or key; those are an Issue's, and the phone has no Issue screen.
The phone holds Tasks apart from Chat state: `TasksModel` is its own observable on the Store,
holding each opened Task's `task.get` (`TaskDetail`), the active Tasks (`task.listActive`), the Tasks
tab's `task.list` (active or archived), the Projects, and the followed unread Tasks. Every snapshot
stays nil until its first read, so "nothing here" is never "not yet known", and a durable event
refreshes only what is held. `HausUI/Tasks` and `HausUI/TasksTab` own the screens;
`TaskChatAdapters.swift`, `TaskListAdapters.swift`, and `TaskPresentationAdapters.swift` are the
seams.

The Tasks tab (`TaskListScreen`) shows the web Tasks page's chips: My tasks (the Tasks the reader
follows, `followed`), All tasks, and Archived. `TaskListSections` groups an active list by activity in
the desktop's order (Working, Waiting, Idle, Failed) and lists Archived flat. A row (`TaskListRow`, after
`tasks/task-list-rows.tsx`) leads with its starter's avatar (a person's photo or a Captain's mark,
`TaskListContent.starters`; the disc when the starter is gone), then the Task's short id as its code
(the iPhone reads no Issues, so no Issue code) and the title, over the Project, model, Machine (only
when the list spans several), and age; rows run newest first and an unread Task chat wears a dot. In
the dense list column a row is the title with its age on the title's line over the code and Project;
the model is in the Task chat's header. Its `+` and Home's "Ask anything" accessory (a compose button
with stock chrome, which beside a split list opens the New Task screen instead of the sheet) start a
Task with
`task.start` (`AskAnythingPlan`): a Project, a Machine (the Project's default first), a model from the
runner catalog, its reasoning effort (the model's default first), a repo from `repo.list` ("No repo"
by default) with a base branch from `repo.branches` (the default branch until another is picked),
and the text as the first message. The picks are four capsule menu buttons on the composer's raised
surface, at their natural width that wrap (`ChipFlowLayout`) and never truncate or scroll: Project and Device, then
model and effort as one chip like desktop's `ModelSelector` ("Claude Fable 5.2 · High") and repo and
branch as one ("zknicker/haus · main", or "No repo"). They and the composer share one raised
`tertiarySystemBackground` surface with a hairline (`composerIsOpaque` for the composer), not
glass, because the sheet is already glass. The sheet's detent is the measured height of the chips and composer; while the
keyboard is up it drops the slack the system adds above the keyboard, measured once the keyboard
settles, so it sits on the keyboard with no empty drawer. A combined chip's menu lists both picks as
inline groups split by a separator (iOS menus draw no section titles), the short one (effort, base
branch) nearest the chip; every group checks the current choice, and Base branch appears only once a
repo is picked and its branches are read. The regular-width brief
groups its inline selects the same way. The Project picker, like the web Home composer's
and New Captain's home picker, offers only joined Channels other than `#all` that have a live
`project.list` record (`AskAnythingPlan.projectChatIDs`), because `task.start` refuses any other
Channel; the field reads "Start a Task". A refusal shows the Server's own message, never the raw
tRPC code. The draft keeps its request id, so a retried send answers the same Task.

The Drive tab's root is the Files browser at the top folder (`DriveBrowserView` given `onRefresh`),
titled Drive as a tab root, read on each Server and on a pull; its folders and files push onto the
Drive stack. The Activity tab (`ActivityTabScreen`, `ActivityTabView`) follows the desktop Activity
page: the Captains working now, each with its live step in the accent (`agent.onActivity`), then every
Captain's settled turns by day, newest first, from `agent.serverTurns` 30 at a time with Load older
activity (`ActivityLogModel`, a page cursor kept as the Server wrote it). A turn row names the Captain,
what woke it (the request's first line, the Issue, or the kind of work, as `agent-turn-row-model.ts`
titles it), how it ended and where, and opens the Chat that woke it or else the Captain's DM. The
desktop strip's this-week meter is not on the iPhone.

A Task opens as one push on the tab's navigation stack, from the Tasks tab, Home, its origin preview,
a chip, its Unread row, or a push. Until the Store holds a record that says whether the Task has a
Chat, the screen is blank rather than guessing. A Task with a Chat opens as `TaskChatView`: the Chat
timeline's own rows and the iPhone composer, under a centered header with the activity disc, the
title, and the activity and model (or the connection state while the link is down). Its menu (`TaskChatMenu`;
with custom chrome a bar item wearing the Chat header menu's two-line glyph, whose circle the bar draws as it does
Back's, since a `GlassChromeMenu` in the bar comes out an ellipse; the system `…` under stock bars)
renames, copies the `[title](task://id)` reference, follows or stops following, archives or restores,
and opens the origin. Its pull requests and files open from the Work pill. A message sent there reaches
the Task's agent with the device's Working Tasks choice (Settings > General > Tasks: Steer, Interrupt or
Queue, `TaskDeliveryPreference` under `haus.tasks.delivery`) as `chat.send`'s `delivery`. Where the Task started is its Started by detail (`TaskStartedByPresentation`: the origin author and
place, or the creator alone), not a transcript row; the menu's Open <place> opens the origin Message. The Task's Chat is the open Chat while the screen shows, so what the reader sees there is
what reads it, and opening it clears the notifications its messages sent. The composer mentions from
the origin Channel's roster, and an archived origin Channel leaves the Task readable without a
composer. The message lift offers reactions, Copy, and Select Text only.

A Task from before Tasks were places has no Chat (`chatId: null`) and is read-only history. It
opens `TaskDetailView`, a read-only details screen with no composer and no control that writes: the
title and description (drawn like a message body, so its references are chips), native fact rows
(status, who started it, created, updated), **Mentioned in**, and **Reminders**, with **Copy
reference** the one menu action. A **Mentioned in** row opens its Channel
or DM at the message; `TaskMention.place` names that Channel or DM, so a row reads `#security` or
`DM`. A Reminder anchored on a Task's own Chat opens that Task.

A Channel Message an Agent started Tasks from shows each one under it (`TaskPreviewStack`, one
`TaskPreviewCard` per Task) at inline density: the disc and the title, which
wraps rather than truncating, then `9 messages · 2 new` (led by `Archived` once archived), then up to
three newest messages. The disc is the activity of the Task record this client holds
(`LiveTaskDisc`, which the shell sets; `TasksModel.record` takes the newest version), the record its
pane and the lists read; with none held it is the preview's active or archived.
The whole card opens the Task through `InAppReferenceRoutes.openTask`, because hosted rows have no
environment. Previews ride `chat.messages` pages as `tasks`; a preview this build cannot read drops
itself, never the page. When an event says a previewed Task changed (a new message, a read, a state
or title change, a follow), the held origin Message re-reads through `chat.message`, whose answer
carries that Message's `tasks`; an answer without the key, from an older Server, falls back to one
`chat.messages` read around the Message (`HausStoreTaskPlaces.swift`).

The Chats on screen are `HausRouter.visibleConversations`, resolved to `HausStore.openChatIDs`:
the selected tab's top route, and in Task mode the conversation under the Task as well. A pushed
Task owns the open Chat while it covers its conversation; beside it, both are open. Only open Chats
acknowledge reads, keep their pages refreshing, and hold back a foreground push.

A message's Task references read as chips. A written `[title](task://id)` is a reference by the
time `RichMessageParser` runs and chips with the Tasks glyph and the link's own words, like the web
App's tertiary chip; a chip reads nothing to render. A bare `GEN-12` names an Issue and stays text. A
tapped chip pushes the Task. There is no Convert to Task in the message lift.

A library link to a Drive file opens that file's Drive route once its metadata is loaded
(`InAppReferenceRoutes.openDriveArtifact`); a link pinned to a revision keeps the artifact viewer,
because Drive shows the newest revision.

Home is the cold-start tab and stands on Server-wide, Store-owned reads (`HausStoreInbox`): the
Chat list's unread Chats, the followed unread Tasks (`chat.unreadPreviews`' rows that name a Task),
and the active Tasks (`task.listActive`). Each stays nil until its first load, so "nothing
unread" is never confused with "not yet known". Captain rows open each Captain's shared chat
(`kind: captain`, read from `chat.list`; the row's unread dot is that chat's). The Projects, Tasks
and People sections render from them, with Mark Read on a row's swipe and long press; Home also reads
the viewer's Captain folders (`captainOrganization.refresh()`) on appear and on a pull, since
no event carries them. Recent is gone (ADR 0038: unread rides each row). Unread shows as row dots,
never counts, and archived Projects restore from Archived projects in Home's "+" menu. The
unread Inbox page, its sidebar row, and the **Active this week**
card (with its `stats.live` read) are retired; the Inbox now holds open Decisions (ADR 0066). The app icon badge is the Server's cross-Server
`chat.unreadChatCount`, the number push puts on `aps.badge`.

Decisions (ADR 0066) live in `DecisionsModel` (`HausAppModel`), which holds `decision.listOpen`
(nil until read), answers through `decision.answer` with a fresh nonce, and on success drops the
Decision at once and supersedes every list read begun before the answer, so a slow read cannot
bring it back; a `CONFLICT` (closed meanwhile) reads as already closed. The Inbox is its own tab, badged with the
open count. Options are numbered from 1 on the card and the Decision screen, and "Something else" takes
the next number. The Inbox tab's root and the `decision(decisionId)` route draw
`DecisionsInboxView` and `DecisionDetailView` (`HausUI/Decisions`) from
`AuthenticatedHausView+Decisions.swift`; answering on the Decision screen replaces it with the next
open Decision. In a transcript, a Message whose body is `decision` carries a
`DecisionCardPresentation` on its `MessagePresentation` (built in `DecisionPresentationAdapters.swift`
against the page, so an answered card can quote the free answer), drops its Markdown fallback prose,
and draws `MessageDecisionCard` with its attachments inside the card. Transcript cells inherit no
custom environment, so the card's answer and "Something else" go through `DecisionCardActions`,
installed at the root beside `InAppReferenceRoutes`. A `decision-reply` body draws as
"Answered: **…**" with a "Decision · <question>" reply line. `ChatMessageBody` decodes `decision`
and `decision-reply` with `try?`, so a malformed or newer body falls back to the Message's text.
`decision.onChanged` joins the live session: each event refreshes the Decision's message entity and,
when the addressee is the viewer, `decision.listOpen`.

A tapped notification is a `PushNotificationPayload` decoded from `userInfo`; keys this build does
not know are ignored, and its `route` is the whole decision. A push for a Message in a Task's Chat
carries `taskId` and `taskShortId`, routes to `.task`, and pushes the Task over whatever is showing,
whatever its conversation ids say; one without opens its conversation: the Channel, the DM, or, for
`conversation.kind: captain`, the Captain's chat by the Captain the Chat list names
(`PushRouteTable.request(for:lookups:)`, opening the Chat by id while the list does not hold it yet).
A message push whose `messageId` is an open Decision `DecisionsModel` holds opens that Decision over
the Inbox instead (`PushRouteLookups.decisionOf`); before routing a message push for the active
Server, `routePendingPush` reads `decision.listOpen` once when it is not held yet.
An Issue push (`issue_assignment`, `issue_comment`) decodes to `HausPush.issue` and opens Home on its
Server, since the phone has no Issue screen.
The rule is one pure function, `PushNotificationRoute.opening(chatID:conversationChatID:taskID:)`:
a push sent before ADR 0053 that names a side conversation's own Chat as `chatId` beside its parent
`conversationChatId` opens the parent Channel, where those messages now live as inline replies, and
the payload reads its `chatId` as that parent so a reader already on it is not bannered. A push for another Server opens nothing, and a malformed one (or any
other `kind`) decodes to nil. A Task push arriving while its Task
screen is up is suppressed like any push for the Chat on screen.

An "Active this week" card keeps its figure and sparkline
on one row at standard text sizes; at accessibility sizes it widens, stacks the header, figure, and
sparkline, and lets the caption wrap rather than truncate. The week behind "Active this week" is sliced per Agent out
of that one usage snapshot (`AgentTokenUsage.summarize`, the App's `summarizeAgentTokenUsage`) on
UTC days, because ranking a week is a question about every Agent at once and a per-Agent read was
never its shape. A Chat row's quoted last line is Server's own `lastMessage` projection and stays
raw Markdown; collapsing it to one plain line is the reader's job.

Swift optimistic Chat and Task rows remain app-local and keyed by the client nonce. A failed mutation keeps its row, marked
"Not sent", for Try Again or Delete, while a successful row remains pending until a refreshed Server
page contains the matching nonce. The transcript is the durable page in Server order followed by
`OptimisticMessageRow.unsettled` rows in send order; pages load as whole snapshots, so a message
that arrives while a send is in flight sits above it, and the page that carries the nonce places
the row by sequence. The send receipt's canonical id is adopted first, so that page swaps the row in
place under the same id. `OptimisticTranscriptTests` pins confirmation, interleaving, rapid sends,
and failed-then-retried rows. On returning to the foreground, the app keeps cached presentation
visible, restarts its streams, and reads the Server snapshot (Servers, Chat list, Agents, members,
activity) in one gathered pass applied as a single repaint. It does not read transcripts itself:
each stream's start reconciles them (below), and reading them here too would load every page twice.
A return from under three minutes in the background with healthy streams skips all of that and keeps
the streams: a frame sent while suspended is still in the socket, and a dropped socket reconnects
and reconciles on its own. A voluntary refresh keeps the connected state; offline is what a failed
refresh or a broken stream reports. Live SSE Chat events coalesce for a
short window (`ChatEventCoalescer`) before the batch applier runs, so a burst lands as one
read fan-out rather than one per frame. The batch tail-reads affected loaded lists concurrently,
and every event-driven `chat.list` read shares one coalesced refresh with a 150ms gather window, so
the `chat.read` echo of the acknowledgement a `message.created` batch made does not read the list
again. Events carry no unread count (it includes followed Task messages and excludes the reader's
own), so the client never patches unread locally.

A cold launch paints from an on-disk launch snapshot before the network answers
(`LaunchSnapshot`, `HausStoreLaunchSnapshot.swift`): the last Server list, Chat list, Agent and
member directories, and up to three bounded latest-message pages (the canvas and open Chats first), written as versioned JSON to Application Support atomically (file protection until first unlock, the
directory excluded from iCloud and Finder backups; Application Support rather than Caches so storage
pressure cannot purge the paint), off the main actor, at most once per two
seconds and again when the app leaves the foreground. It is a cache: scoped to the signed-in Haus
user and to the App protocol (`HausAppProtocol.version`) of the build that wrote it, discarded on a
format-version, protocol, user, or decode mismatch, cleared on sign-out, and replaced by the live
load. The protocol scope is the only on-device state a contract change has to clear: transcripts,
read positions (`ChatReadLedger`), and composer drafts live in memory, and the last-open destination
is a Channel or DM id that a deleted Chat simply fails to restore. Protocol 13 ships with ADR 0053's
one-time migration, which moved side conversations into their parent Channels as inline replies,
renumbered those Channels' sequences, and marked them read; a snapshot from protocol 12 holds pages,
sequences, and unread counts that are no longer true and would report stale visible sequences to the
read ledger before the live load replaced them, so it is deleted unread
(`LaunchSnapshotTests.protocolMismatchIsDiscarded`). The live launch is `server.list`, then the Chat list, Agent list, and identity-synced
member list together, then the mounted pages, then the streams, whose first starts reconcile
against those reads; Computers and the badge load after the shell is up. A painted launch whose live load fails stays on the painted state, reports
offline, and retries with backoff.

The Chat projections the shell renders every frame — message rows and the destination list — are
memoized in the Store behind a structural invalidation contract: their input fields are stored
privately in `HausStore` and published through accessors whose setters drop equal-value writes and
retire exactly the cached projections that field feeds. A new field a projection reads must join
that "Projected Server state" block, and a projection must read its observable inputs before its
cache check so a cached answer leaves the calling view subscribed to exactly what a rebuilt one
would. Rows are cheap to rebuild; body parsing is not, so each message's parsed body (visual fences,
rich blocks, resolved reference chips) is memoized by id, content, and a reference revision
(`MessageBodyMemo`, `ReferenceDirectory`) that moves only when a chip-visible name, avatar, or
channel appearance changes. Presence and unread churn rebuild rows from cached bodies, and a page,
optimistic-row, or cloud-work write retires only the Chats whose values changed. Optimistic rows adopt the canonical Server message id from the send receipt, so a pending
row's presentation id is a real Server id from that moment and its ForEach identity never changes
when the durable row arrives. Chat and Task timelines keep a 200-message window in Server sequence
order. `chat.messages` reads 50 rows using exclusive `beforeSequence`, `afterSequence`, or
`aroundMessageId` selectors. Moving either direction evicts the opposite edge and leaves a cursor
for reloading it. UIKit reuses visible cells; a surviving visible row and its pixel offset anchor
window changes. New events update overlapping rows while reading older history, without joining
disconnected ranges. Returning to latest replaces the window when needed.

The Store retains six recently used Chat windows, protecting mounted, sending, and loading Chats.
Filtered inline-reply windows have the same 200-message bound and a separate six-root cache.
Derived message projections and visual-height measurements are retired with evicted history.
Search and reply-reference jumps fetch a page around the target instead of walking every older page.
History requests carry identities so a superseded response cannot overwrite a newer navigation.
Deploy the Server paging contract before distributing this iOS build: older Servers reject the new
forward and around-message selectors. Older iOS builds ignore the added response cursor.

The 200-message window is a deliberate iOS difference from the App, whose loaded pages stay loaded
([Realtime](../api/realtime.md#transcript-cache)): a phone bounds memory and cell work, so recovery
reloads only the window a list holds, and a list scrolled into history skips tail reads and reloads
its newest page when the reader returns.

**Realtime streams.** Events notify; reads own recovery. There is no replay, event cursor, or catch-up walk
(`chat.eventHead` and `chat.events` are gone). [Realtime](../api/realtime.md) is the shared
contract and `specs/realtime-events.md` the normative spec; this is the iPhone's shape of it.

`HausStoreEventStreams.swift` runs one focused subscription per `RealtimeStream`:
`chat.onMessageCreated`, `chat.onMessageReactionUpdated`, `chat.onRead`,
`chat.onLifecycle`, `claim.onChanged`,
`task.onCreated`, `task.onUpdated`, `task.onFollowUpdated`, `agent.onLifecycle`, `agent.onActivity`, `computer.onUpdated`,
`server.onUpdated` (the membership sentinel), `project.onUpdated`, and `artifact.onUpdated`. These are
`RealtimeStream.liveSession`. The other cases (`agent.onUpdated`, `agent.onExecutionJournal`,
`modelConnections.onUpdated`) are modeled with their payloads but not subscribed until a surface reads what they
invalidate. `project.onUpdated` re-reads `project.list` once loaded (the Projects tab's and the Task picker's)
through the coalesced pass. `artifact.onUpdated` re-reads the named file's open previews at once (every open
preview for a null id) and the browsed Drive folder and each place's recent files through the coalesced pass.
`computer.onUpdated` owns Agent presence beside the lifecycle stream: after a
Server restart the streams resubscribe before the Computer reattaches, so their start reads an
offline Agent list, and only the attach's `computer.updated` says presence came back. Its events
run the same coalesced owned-projection pass a start does (Agent list and activity, and
Computers). Each
stream ends and restarts alone with capped backoff (1 s doubling to 30 s, reset after 30 s
connected); a sibling never notices. The connection indicator follows only the message and Agent
lifecycle streams. Chat events coalesce into targeted reads (`ChatRealtimeEffects`): a tail read per
loaded list for a new message, a `chat.message` read per changed annotation, one shared Chat list
read. Task events coalesce the same way against `TasksModel` (`TasksModel.apply`,
`applyTaskPlaceEffects`): only a held Task detail or Task list reads (a Task agent's run starting or
settling is a `task.updated`, so a held activity stays current), a changed Task's held origin preview
re-reads through `chat.message`, and the followed unread Tasks read again once held.

Recovery is anchored to the subscription start (`RealtimeReconciliation`). A read that finished
before a stream subscribed can miss a commit whose event fired before the subscription existed, so
every successful start, whether a first connect, a transport reconnect, or a restart after failure,
reconciles the projections that stream owns (`RealtimeStream.ownedProjections`). A projection whose
latest landed read began after that start is skipped, and starts landing together (a launch, a
foreground, a dropped socket) share one pass, so each open list reloads once. The message stream
keeps its cheap path: every start tail-reads each loaded list, and only its restart adds the bulk
reload, which also repairs a Task preview whose message event it missed. Bulk transcript recovery
reloads the open lists' loaded pages and marks off-screen lists to reload when shown. The same
clock makes the newest-started `chat.list` and `server.list` read win, so a slow foreground
snapshot never overwrites a reconciliation that already landed.

The Task streams own `taskDetails` and `unreadTasks` (`RealtimeProjection`); the message and read streams own
`unreadTasks` too, because a Task message or read moves a followed Task's Unread row.

Refusals follow the coded `hausRefusal` only, never a bare tRPC code. `membership_lost` is final
for the Server: every stream stops, in-flight reads are cancelled (a cancelled read writes nothing),
the Server's state is purged, and the Server list reloads (`handleMembershipLost`). Departures and
Server deletion publish `server.updated`, so the `server.onUpdated` sentinel delivers that refusal
even while no Chat event is flowing; a `server.list` read that no longer holds the active Server runs
the same purge. `role_required` stops one stream and clears nothing. `UNAUTHORIZED` refreshes the
Haus AppSession and restarts with backoff; anything else restarts with backoff. A `chat.onLifecycle`
`deleted` purges one Chat the same way.

Agent creation stays inside that same canonical message pipeline. `HausModels` decodes the
`agent-created` body on each message, but the timelines draw nothing for it: the announcement's own
`@handle` mention is the way to the new Agent, so the body is provenance and a directory-refresh
trigger. There is no review sheet and no client-side creation: the Agent already exists by the time
the message arrives. An unknown body kind degrades to `.unsupported` and reads as its plain content.

The directory refresh is the one place the phone differs from the App. This client does not
subscribe to `agent.onUpdated`, so the event the App uses to invalidate `agent.list` after a
creation does not reach it. The body itself is the notice instead: `chat.onMessageCreated`
tail-reads the affected loaded lists, and each tail page is scanned for an `agent-created` body
naming an Agent the directory does not hold, refetching the directory once when it finds one
(`namesUnlistedLiveCreatedAgent`, `HausStoreMessageLoading.swift`). What keeps that from becoming a
standing refetch is that a body reading retired is skipped: the body is projected from the live
`agents` row on every message read, and the page scanned was read moments earlier, so a retired Agent's
body already says retired and is never mistaken for a stale directory. The one case that does repeat
is an Agent whose Computer was removed — `computers/service.ts` nulls `computerId` without retiring,
which drops the Agent from `agent.list` while it is still live — and that costs one extra directory
read per batch touching its Chat until the Computer returns.

The mark reads from whichever of its two sources currently knows the Agent. Server projects the live
`agents` row into the body on every message read, so the body is true when the page is fetched and
then ages with it; the directory is refetched on its own schedule. `PresentationAdapters` therefore
prefers the directory entry for the name, the face, and liveness, and falls back to the body when the
directory does not hold the Agent — absence is not evidence of retirement, for the removed-Computer
reason above.

Utility navigation stays on the same Server contracts and Store cache. One search surface serves the
active Server, reachable from the Chat header and from the sidebar's own chrome button. Like the
desktop command menu, it unifies in the UI rather than in the API: chats match locally against the
Store's chat directory and appear immediately, while messages resolve through `chat.search` behind a
debounce and each result is resolved against the canonical chat directory. A Server search failure
degrades the message section alone and leaves chat matches usable. Selecting a message result selects
its Chat, scrolls the loaded page to that message, and highlights it briefly; a result whose Chat has
left the directory reports a failure alert in the sheet instead of dismissing into an unrelated Chat,
and a message outside the loaded window is fetched by its authorized `aroundMessageId` selector.
A failed lookup offers retry without walking the entire transcript. Archived channels load
through `chat.listArchived` and restore through `chat.unarchiveChannel`, and a successful restore
dismisses the sheet and selects the restored channel through the same pending-selection wait a newly
created channel uses, because both reappear only on the next Server chat list. Channel creation calls
`project.create` with the name only; the form's Agent choice is not sent until the Project settings
work (J4) replaces it. These sheets receive narrow async closures from
`HausApp` so `HausUI` remains independent of tRPC and does not invent mobile-only ids or records.

Swift Chat and Task composers use the system inline Photos picker and Files importer plus a focused
AVFoundation camera surface on physical iPhones. Photos and Camera expand from the composer into one
rounded, local attachment portal; they do not create routes or full-screen covers. The portal card is
painted to the true screen bottom and the keyboard simply stays up *behind* it — the portal never
dismisses it, so nothing behind the card resettles while a portal is open. The portal also never
changes the composer's shape: the plus button on a collapsed composer opens the source menu over the
pill without expanding it. Focus alone keeps the one-line pill, as ChatGPT's does: the composer grows
into the card only when a focused draft needs a second line at the pill's field width
(`MessageComposerView.shouldExpand`), or when an attachment lands in its strip. The card grows up
over the transcript rather than lifting it (`ComposerFloat`). What can still pull the keyboard out mid-portal is a system
surface, such as a first-run Photos or Camera permission alert; for that case the Chat screen freezes
the keyboard bottom inset it lays out against (`ComposerPortalFreeze`), so the transcript and composer
stay pixel-static for the portal's whole lifecycle and the keyboard is restored on close only if it
was up when the portal opened.

The Chat canvas answers the keyboard by hand. The Chat route's geometry ignores the keyboard
entirely (`.ignoresSafeArea(.keyboard)`), and the Chat screen reads the keyboard itself through `onKeyboardInsetChange` (`KeyboardInset.swift`): a
probe pinned to UIKit's `keyboardLayoutGuide`, which follows a finger through interactive dismissal
frame by frame, plus the announced end frame of `keyboardWillChangeFrame`, which lands a keyboard
that leaves while the screen is mid-transition. Each reading carries its own transaction — the
keyboard's curve (`ComposerKeyboardMotion.travel`) when UIKit animates the keyboard, none while a
finger drags it — so the composer rides the keyboard's top edge through the rise, the fall, and a
drag in either direction. A keyboard frame counts only while something is first responder: after a cancelled back
swipe out of a Task, UIKit keeps reporting a 233-point keyboard that is not on screen.

Do not go back to SwiftUI's keyboard safe area read through the shell's `GeometryReader`: it
floated the composer a growing gap above the keyboard as a draft grew (about 57pt at six lines),
went stale across a pushed screen's pop so a returning keyboard covered the composer, and, with a spring on every step, trailed the finger through a drag.

Three gestures put the keyboard away. Dragging the transcript down into the keyboard dismisses it
interactively (`keyboardDismissMode = .interactive` on the flipped table) and is cancellable by
dragging back up. A tap on the transcript that lands on no row control resigns the composer
(`onContentTap`); links and controls still act on that tap, and a long
press still lifts the message. A pushed Task resigns the composer first and does not raise
the keyboard again when it pops; a sheet, which takes the keyboard for itself, hands it back on dismissal the way UIKit does. A
pushed Task keeps the system bar and native keyboard avoidance, and needs none of
this.

The card overlaps the keyboard because it is drawn in a window of its own. The keyboard is not part of
the app's window — iOS paints it in `UIRemoteKeyboardWindow`, above everything the app draws — so a
portal layered inside the app window is cut off wherever the two meet, whatever its z-order. The
screen still owns the state: `ComposerInteraction` stays the single source of truth and the screen
registers itself with `ComposerPortalPresenter` on appear and resigns on disappear (Chat and Task
both host portals, never at once, and a leaving screen only clears a registration still its own).
`ComposerPortalWindowController` mounts one `ComposerAttachmentPortal` from that registration in a
full-screen overlay window whose level is overridden on the *getter*, because UIKit clamps an assigned
`windowLevel` back below the keyboard's. That window is never made key — the text field's first
responder, and so the keyboard itself, must stay with the app window — and it passes every touch
straight through unless a portal is actually open (`ComposerPortalWindowRule`); a card that is only
leaving, or a media card collapsing into its landing tile, hands taps back to the composer underneath.
Because the portal now measures against the display rather than against the screen that opened it, the
composer reports `composerSurfaceFrame` and `morphDestinationFrame` in `.global` — window coordinates,
which the two windows share exactly: both fill the same scene, in every orientation and pane layout.

The media card is inset a uniform 12pt from the display on both sides and the floor
(`ComposerPortalGeometry.nestingInset`), and rounds its corners with a fixed *number*
(`ComposerPortalGeometry.mediaCornerRadius`, an approximation of the display's rounding minus the
inset) — never with a concentric *shape*. SwiftUI resolves `.concentric` against settled layout,
not against each frame of an animation, so a card clipped with it kept a square corner for the
whole menu-to-media morph and only rounded once its frame arrived; and the resolved concentric
value cannot be read back as a number on iOS 26 (a UIKit `containerConcentric` probe leaves
`layer.cornerRadius` at 0, and `GeometryProxy.concentricCornerRadii` arrives only in iOS 27). The
card therefore clips with one continuous rounded rectangle at every overlay: the source menu keeps
30 (it floats mid-screen with no bezel relationship), and the menu-to-media morph interpolates the
radius alongside the frame, so the corner travels with the card instead of arriving after it.

The source menu that opens the portal is placed on the composer input it came
from: its bottom edge centres the card on the input, never sinking below the composer's own bottom
edge and never rising off the top of the screen (`ComposerPortalGeometry.sourceMenuBottomPadding`), so
the card overlaps the composer rather than standing on it. It pops out of the plus button — a scale
from the button's position in the card's unit space, no offset travel — and leaves flatter and faster
than it arrives. The card wears the portal's one interactive glass surface for the card's whole
life, never per overlay: mounting or unmounting glass at the menu-to-media flip left the plate
fading on the system's own schedule, a second stretched outline lingering over the arriving media
card. Only the menu rows are ever glass *content*, and everything media-related — the black
backdrop and the media views — crossfades in a plain sibling layer outside the
`GlassEffectContainer`, clipped to the same morphing shape. On device the container composites its
glass layer above plain views inside it, so media content placed inside the container rendered as
a blank black card under the plate; the Simulator renders glass flat and never shows this class of
bug, so glass layering changes are device-verified, never sim-verified. A single outline at every
frame is what makes the menu read as transforming into the media card. The rows carry plain fills,
because glass cannot sample glass. A drag on the open menu carries it a few points toward
the finger on UIScrollView's rubber-band curve and springs it back on release
(`ComposerPortalRubberBand`), and Reduce Motion replaces the pop and the pull with a plain fade. That
portal returns along the same bottom-leading path into the attachment
preview area so source, selection, and staged result remain spatially continuous; that return flight
is one interruptible spring that retargets as the landing tile settles, and the composer stays live
beneath it — a new portal, a send, or a Chat switch mid-flight abandons the flight rather than
waiting on it. The composer itself
is a floating interactive glass surface — the system's press bloom, with no overlay of any kind on
iOS 26 — and the transcript scrolls to the screen bottom and passes beneath it via a
bottom safe-area inset rather than ending above an opaque band. Opening the source menu also warms
`ComposerPhotoLibrary`, the picker's session object: an already-authorized library fetches its most
recent 400 image assets and starts caching thumbnails at the grid's cell size off the main actor, so
the card's morph into the photo grid paints an already-filled grid rather than a blank one during the
morph. Warming never itself requests authorization — an undecided or denied library still asks only
when the user actually opens Photos — and the picker's own mount-time load reuses whatever warming
already fetched. `PHImageManager`'s opportunistic delivery paints the fast, degraded decode first and
upgrades each cell in place when the full-quality result lands, instead of holding a cell blank until
the slower decode finishes. Selected files stay in a composer-owned temporary directory
until the message succeeds, and imported security-scoped URLs are copied while access is active rather
than retained or buffered into memory. Chat-canvas staging belongs to the Chat, not the screen: it
survives a Chat switch and a push-over, and is discarded only by a successful send, by removing the
tile, or by the destination leaving the Server list. A Task composer is screen-owned, so a popped
Task abandons its staged files to the temporary directory. Sending reserves each file
through the existing `attachment.reserve` procedure, uploads bytes through the authenticated raw
attachment route, then associates the returned attachment ids through `chat.send`; no native-only
attachment record exists. A file is reserved in the Chat its composer sends to. Pending rows show the selected files while
upload is unresolved, with no upload indicator; a failed send keeps the text and files on its
"Not sent" row for Try Again, and successful Server attachments render identically in
Chat and Task timelines. Opening an image attachment opens the attachment viewer described
above; every other kind resolves its cached file and presents the native Quick Look surface. The
client enforces the Server's 50 MiB limit before reservation.

Message reactions render as the App's die-cut stickers (`Sources/HausUI/Chat/Reactions/`), on a
compact row under the body: one sticker per reactor per emoji in the Server's order, four drawn and
the rest behind a "+N", 19pt apart on one baseline. Each leans exactly 8°, even places left and odd
right, the App's `stickerTilt`, so a pile poses the same on both clients; the landing burst's seed is
the App's FNV hash. The pile scales with Dynamic Type as one piece, capped at 1.6×. A sticker
is a bitmap `StickerImageRenderer` draws once per emoji: the glyph at 160pt, its alpha blurred and
thresholded back to a hard edge in Core Image for a round-brush outline, and a soft close
shadow. The outline is white in light mode and near-black (`#0A0A0B`) with a lighter shadow in dark
mode, matching the App's `--reaction-diecut` token; bitmaps cache per emoji and appearance.
`chat.react` sends the viewer's reaction; its receipt patches every loaded page carrying the
message and `message.reaction.updated` refetches the affected lenses. Tapping a sticker toggles the
viewer's own emoji.

Long-pressing a durable message, in a Chat or a Task, lifts it (iMessage's long press;
`Sources/HausUI/Chat/MessageActions/`): `MessageLiftPresenter` covers the screen without animation,
everything else dims to black at half opacity, and the message is redrawn where it was pressed in
its own shape — the Captain's or person's bubble in its colour, a Task agent's prose on a card
(`MessageLiftShape`). Each row reports its bubble's frame in the row (`reportsLiftFrame`, into
`MessageLiftFrames`) and `TranscriptListView` hands the press the row's window rect, so the lift lands
exactly on the bubble; `MessageLiftLayout` keeps it there when the reaction bar above and the menu
below fit, slides it down or up when they would not, and cuts a message taller than the room between
them. Bar and menu hang off the bubble's edge — the start for an agent, the end for the viewer. The
transcript never scrolls or insets for it. The bar (`MessageReactionBar`) is a glass capsule of the
head of the viewer's frequently used emoji, kept in `UserDefaults` by `FrequentEmoji` and seeded with
the App's quick four plus 🔥 and 👋 — the viewer's own on an accent disc, so pressing one takes it
back — then a smiley. The menu (`MessageLiftMenu`) is a glass list: when the message has reactions, a
"6 reactions · You, Blippy, Cove" row that opens the reactors list (one line per sticker, the
viewer's own first with a checkmark and removed on press, which is iOS's place for what the App shows
on hover); then Reply (where the Chat has inline replies — the only reply, since there are no
Threads), Copy, and Select Text (a sheet with the message selectable, all of it selected); then, for
a Captain's message, View Turn Details. A Task's lift keeps reactions, Copy, and Select Text. A tap
outside puts the message back; a chosen action runs after the lift has gone, so a push or the
composer's focus never races the dismissal. VoiceOver cannot reach the row's long press, so each
message's identity block reads as one element — author, time, body — carrying the lift's actions
as rotor actions, Select Text aside (React opens the lift; `MessageRowAccessibility`).

The smiley opens the emoji picker over the lift at 75% of the screen (draggable to full; the
reactors list opens the same way)
(`Sources/HausUI/Chat/Reactions/Picker/`): a search field on the ordinary keyboard, Frequently used,
then every Unicode group in one lazy grid with a category bar along the bottom, and a long press on
an emoji that takes skin tones offering them in a popover. The data is
`Resources/emoji-catalog.json`, generated by `scripts/generate-emoji-catalog.ts` from the pinned MIT
datasets `unicode-emoji-json` (order, groups, CLDR names, versions, skin-tone support) and `emojilib`
(search keywords, so "dino" finds 🦖). `EmojiCatalog` drops emoji newer than the OS draws (Emoji 15.1
before iOS 18.4, 16.0 before iOS 26.4, then 17.0) and anything `ReactionEmoji` (a port of the
Server's `normalizeReactionEmoji`) rejects, and every pick is checked by it again before sending. A
reaction chosen in the lift is sent once the lift has gone, and its stamp follows.

Only a reaction that arrives live stamps in: the 0.65s fall from 8×, squash, and a dust burst drawn
in a `Canvas`, with a 2pt row thud and a rigid haptic on the landing frame. `ReactionStickerBoard`
holds that app-local state beside, never inside, the durable pages: the fresh-reaction ledger
(ported from the App's `fresh-reactions.ts`), the viewer's unconfirmed adds, and running stamps,
which the sticker samples by time so a recycled cell picks a stamp up at the right frame. Every row
reports its pile, empty ones included, because a message's first pile is its baseline; history and
relaunches therefore render at rest. Reduce Motion keeps the haptic and drops the stamp. Transcript
cells do not clip and stack newer rows over older ones (`TranscriptCell`) so a fall can pass over
the messages above, and an add chosen in the lift waits for the lift to close before it
stamps.

## Ownership

Haus Server remains the canonical owner of collaboration state. Haus Computer does not know whether
a request came from desktop or iPhone. The iPhone app owns only presentation state, settings, optimistic
UI, and its in-memory Store cache. When connectivity is lost, persistent UI renders only server data
already present in that cache.

Shared wire contracts and model projections belong in `HausModels`; authenticated operations,
realtime delivery, and recovery belong in `HausTransport`. Each Server procedure the phone calls
through the typed path is a `HausProcedure<Input, Output>` in a per-area namespace
(`TaskProcedures`, `ProjectProcedures`, `AgentProcedures`, `DriveProcedures`,
`ModelConnectionProcedures`), and `TRPCClient.call` runs it. `HausUI` receives narrow models and
closures from `HausApp` rather than owning Server transport or inventing mobile-only records.

The Chat timeline uses cursor-based pages. Live events trigger targeted reads, and every stream start
reconciles the projections that stream owns; nothing replays missed events. Optimistic sends
remain app-local and are keyed by the client nonce. A pending row retires only after the canonical
Server message arrives; a failed send stays in the transcript as a "Not sent" row for an explicit
retry.
Optimistic rows never patch durable history.

The native Chat shell navigates over a typed destination rather than assuming every sidebar row is a
persisted Chat. A durable destination carries a Server Chat id; an implicit Captain chat destination
(`implicitCaptainChat`) carries only the Captain id, for a Captain whose one shared chat
(`kind: captain`, ADR 0062) the Chat list does not hold yet. Its first text send uses `chat.send` with
`targetKind: captain`, then adopts the Chat id from the receipt and never creates a placeholder record.
Listed Captain chats and person-to-person DMs are durable destinations; human peers resolve their current
name, handle, and avatar from the member directory, with a former-member fallback when the directory no
longer carries them. There are no DMs with Captains.

Native composers query `chat.mentionOptions` against either that durable Chat or the implicit Captain
chat target (`targetKind: captain`). A Task's composer queries the Task's own Chat, whose Skills come
from its Project's Captains, so a Task started from "Ask anything" has a roster too. `@` offers Agents and humans, `#` offers channels, and `$` offers the Skills the chat's Agents
carry; selecting one writes the shared `agent://`, `user://`, `chat://`, or `skill://` markdown
reference into the draft. The Server sends a Skill's `insertText` bare where every other kind arrives
with its sigil, so the composer adds the `$` and a Skill selection serializes as
`[$agent-browser](skill://agent-browser)`, matching what the App compiles at submit. An option whose
kind this build does not model drops that single row rather than failing the whole roster's decode.
The iPhone picker is a card standing on the composer input — the composer's own glass and horizontal
inset, its resting corner, and rows grouped under a muted header naming the kind (Agents, then Humans,
then Channels, then Skills) so no row has to caption itself. A Skill row wears the sparkles glyph in
the transcript chip's own purple ink, inside the neutral box and `box / 3` corner a channel row's
`ChannelIconBox` uses. The first row carries a soft highlight, the list caps at four and a half rows
and dissolves its bottom edge over the cut row, and the whole card springs up out of the composer
edge on arrival and fades quickly on the way out (opacity only under Reduce Motion). Chat and Task rows parse that
markdown into chips and resolve live identity by immutable id — an Agent or human by avatar and current
name, a channel by its `ChannelIconBox` glyph and configured color from the Chat list — falling back to
the persisted label when the target is unresolvable. Chip and picker labels carry no `@`, `#`, or `$`: the mark
already says what the reference is, so `ReferenceLabel` strips the sigil from resolved and fallback labels
alike and reads a channel's stored slug as a title, `onboarding-owner` as `Onboarding Owner`. The inserted
markdown and the reference target are untouched. A one-line preview has no mark to say what a
reference is, so `RichMessageParser.oneLinePreview` mirrors the App's `messagePreviewLine` instead:
every link reads as its link text as written (`#product`, `@Blippy`, `$agent-browser`), and heading,
bullet, emphasis, and code markers drop away. Human references remain visual and do not create
attention or notification behavior.

The composer shows a picked reference as that same chip, not as its Markdown. Its field is an editable
`UITextView` (`ComposerTextView`) over the transcript's TextKit 1 stack and `RichReferenceLayoutManager`,
while the draft binding stays Markdown: `ComposerDraftText` turns the draft into shown text — each
`agent://`, `user://`, `chat://`, or `skill://` link the picker writes becomes a chip run carrying its
Markdown, and every other character stays exactly as typed — and reads the shown text back into the
same Markdown, so a send is byte-identical to what the picker inserted. A chip edits as one piece: a
delete or replacement that reaches into it takes the whole run, and a caret never rests inside it.
Typing outruns SwiftUI's updates, so a binding update can still carry the draft from a keystroke ago;
`ComposerDraftEchoes` ignores those late echoes and rebuilds the field only for a draft written from
outside it (a picked mention, the clear on send, a restored draft) — rebuilding from an echo dropped
typed characters. Focus stays the caller's `.focused(_:)`, which drives the hosted view's first
responder status the way it drove the `TextField` it replaced; a second, hand-rolled bridge fought it.

The phone chips every kind the App chips, not just the three the picker offers. `RichReferenceWireForm`
reads a link target in the App's own precedence — `agent://`, `user://`, `chat://`, `plugin://`,
`app://computer-use/`, `skill://`, then a shared-library artifact link on the open Server, then a leading-`/` path split into a file or a directory by its final
segment, then an `http(s)` link read as a pull request when the URL names one and as an ordinary site
otherwise — and a target that matches none of them is still a link. The App renders one as an ordinary
anchor, so the phone does too: `[report.html](haus://workspace/out/report.html)`, the form the Agent
system prompt tells Agents to write, reads as `report.html` underlined in the system link ink, never as
its raw Markdown. A bare address in prose is chipped too, because the App's Markdown autolinks one
before its chip renderer ever sees it; only explicit `http`/`https` addresses qualify, so a `www.`
prefix or an email address stays prose on the phone where the App would link it. A leading `/` is the
shared contract's whole path test, so a protocol-relative `//host` target reads as a path reference on
both clients rather than as an address. `RichReferencePresentation.mark` names what a reference draws before its
label — an
avatar, a Channel's colored box, or a flat `HausIconName` glyph (sparkles for a Skill, a plug for an
app or plugin, a file, a folder, a pull request, a globe) — and `ReferenceLabel` shapes what it says:
a Skill id through the App's `formatSkillName` rules, a pull request as `#<n>`, a web link as its own
words or, when those words are the URL, as its host. Agent labels take the App's accent — its
Agent chip is the only one the App colors, `chipColor === 'accent'`, which resolves to
`--accent-soft-foreground`, the accent mixed with the page's own foreground (70/30 in light, 80/30 in dark). Skill labels take
the App's `--skill-reference`
purple; every other kind that carries no identity color reads in foreground ink, which is what the
App's default chip foreground resolves to in both themes. `ReferenceLabel` also carries the label half
of the App's `skillAppearanceOverrides` and `capabilityAppearanceOverrides` — `gh-issues` reads as
`GitHub Issues`, `github` as `GitHub`, and every Chrome key as `Chrome` — read before the skill-name
formatter, the way `getMentionDisplayLabel` reads them, and keyed the way `getMentionLookupKeys` keys
them: a Mac app on its label alone, so `app://computer-use/com.google.Chrome` written as `Chrome` takes
the Chrome name and mark while the same bundle id written as `Google Chrome` keeps its words and the
plug; every other kind on its own target ahead of its words. The Skill mark is drawn smaller than the rest,
mirroring the App's 16px against 18px.

The glyph half of those overrides carries over with the labels: a GitHub Skill wears the GitHub mark
in the Skill's own purple, and every Chrome key wears the Chrome mark in the App's `--success` brand
ink. A brand ink takes the whole chip foreground, mark and label both, because the App's `brandColor`
lands on `--chip-fg`. A picker row shows only the marks the composer's own triggers reach, which for an
override means a Skill, and no Skill override names a brand ink: a `$gh-issues` row swaps the sparkles
for the GitHub mark and keeps the Skill's purple, as it does on the App.

Two gaps are deliberate. The App fetches a favicon for a web link and a bundled icon for a Mac app,
and the wire form carries neither, so the phone draws the globe and the plug instead. And the App's
`image` kind has no wire scheme at all — it is a composer attachment there — so nothing can persist one
and the phone does not model it.

A chip is not a hover surface, so activation is the phone's only interaction and it is deliberately
narrow. What opens is a real `.link` attribute, written by `RichMessageAttributedText` over a link
run's words and over a chip's whole run, the mark's spacer included, so the mark opens the reference
rather than sitting in a dead margin before it. Only the schemes the system routes qualify, which is `http`, `https`, `mailto`,
and `tel`: a website or pull-request chip opens its address, a `haus://` resource draws as a link
and stays inert because nothing on the phone routes one yet, and an Agent or Channel chip carries no
`.link` at all, where the App opens a profile or a channel. A Message chip is an in-app route: a
stored body may still carry the legacy `chat://<chatId>?thread=<messageId>` form the Server once
wrote for a side conversation, which `MessageReferenceTarget` reads ahead of the Channel form (a shared artifact chip is the other in-app
route, described with pages above) (any other query on `chat://` is no reference,
as in the shared parser). It wears the message glyph, keeps the link's own words, and keeps that wire
target as its `.link`; the coordinator asks `InAppReferenceRoutes` before handing any URL to the
system, and the App's installed route opens the Channel or DM on the canvas, revealing the Message,
where that conversation now lives as inline replies (ADR 0053). A table cell is SwiftUI
`Text` rather than the text view, and a `Text` link inside a hosted transcript row never receives its
tap. So a cell carrying exactly one link is that link as a whole: it drops the dead `.link`, takes a
tap gesture that calls `openURL`, and gives up text selection, which would take the tap.
`RichMessageTableView` installs `inAppReferenceRoutes()` on that `openURL`, so a Message chip in a
cell opens its Message the same way. A cell with two or more links still draws them, and they stay
inert on the phone. UIKit's own link machinery decides the
tap, and `RichMessageLinkCoordinator` — the representable's `UITextViewDelegate` — decides only what
it means: `textView(_:primaryActionFor:defaultAction:)` returns a `UIAction` that hands the address
to `UIApplication.open`, and `textView(_:menuConfigurationFor:defaultMenu:)` returns nil so a link
offers no menu of its own against the row's. The long press still belongs to the row's message lift,
which this view refuses for `UILongPressGestureRecognizer`; word selection, its handles, and its
edit menu are the text view's own and untouched, which is what a recognizer of ours could not manage
— UITextView's word selection is a `UITextMultiTapRecognizer`, not a `UITapGestureRecognizer`, so
`require(toFail:)` never bound to it and a double-tap on a link opened it instead of selecting the
word. A run's ink and underline are its own: the text view clears `linkTextAttributes` rather than
setting them, because an anchor draws in the App's link color and a chip in its own tint, and one
overlay dictionary cannot say both. Being real links is also the accessibility route — VoiceOver
lists them in the links rotor, which a private attribute gave nothing to.

A chip is a run inside the message body, not a box beside it, and not a picture of one — and it has
no ground, because the App's has none either: its chip is the transparent `tertiary` shell at
`padding: 0` and `font-size: inherit`, so a reference is enhanced inline text rather than a badge
sitting in a sentence. The phone draws the same two enhancements. The label is
set in the body's own font at the body's own point size on the body's own baseline; the identity
mark is painted at the run's leading edge, and a dotted rule under the label's own glyphs. So the
words after a mention keep their rhythm, a selection
drags straight through it, and a line carrying a mention keeps the pitch of a line of plain words —
asserted directly, as identical line-fragment heights for a wrapped paragraph with and without a
mention. The body is a non-editable, non-scrolling `UITextView` (`RichMessageTextView`) over a
TextKit 1 stack the app builds by hand rather than letting `UITextView` pick one, and
`RichReferenceLayoutManager` paints in `drawBackground(forGlyphRange:at:)`, the hook the engine
already calls with the text container's origin in view coordinates. `RichReferenceMarkGeometry`
owns the arithmetic, all of it a fraction of the line's own box — the font's ascent above the
baseline and its descent below. The mark is four fifths of that box, centered on it, which leaves a
~16pt mark inside 17pt body text; the Channel glyph's box keeps the `box / 3` corner `ChannelIconBox`
gives it, taken from the mark's own edge. The gap after the
mark is a quarter of the point size, the App's own `--spacing` step beside its body text. So the
whole reference scales with Dynamic Type.

The dotted rule is the App's, in the label's ink: a dot every other dot's width, tiled from the
label's leading edge with each dot centered in its tile, under the label's glyphs alone and never
under the mark. Two things about it are the phone's own. The dot is a shade thinner than the App's
`0.12em`, and it hangs on the line's floor rather than below it, because the App spends its
paragraph's `1.6` leading on the room under its words and the phone has none to spend: the text view
clips to the height the row was measured at, so a rule below the line's descent would be cut in half
on the last line of a message. A dot that would not fit whole inside the label is dropped rather
than drawn clipped. Both ends of the rule are the label's own selection geometry — the rects
`NSLayoutManager.enumerateEnclosingRects` reports for those characters — rather than a union of the
label's per-glyph boxes, because a glyph's box is measured to wherever the next glyph starts, and
across a bidi level boundary that is the neighbouring word: a Latin name inside a Hebrew sentence
drew a rule running from the word before the mention, under the mark, and into the word after it.

The mark's horizontal room is bought in the text itself. `RichMessageAttributedText` writes the
reference as a run of two pieces — a zero-height `NSTextAttachment` wide enough for the mark and the
gap after it, then the label — both
carrying one `.hausReference` attribute. Zero height is what keeps the line box untouched, and
the attachment is held against the label by a word joiner because an attachment character is
otherwise a line-break opportunity and a label may not come away from its own mark. Nothing is
bought after the label, mirroring the App's `padding: 0`: punctuation hugs the last word and a
following word is separated by its own space, exactly as in plain prose.

The label itself is written verbatim, spaces and hyphens intact, and whether its words may come
apart is decided per break opportunity by `RichReferenceLineBreaking` through the layout manager's
delegate. A label keeps together whenever the whole run — the spacer and the label — fits within
the container's usable width, so a mention moves whole to the next line rather than splitting. Only
a run too wide for any line may break, and then only at the label's own word boundaries; it is never
hyphenated. Sealing those boundaries shut instead — the non-breaking spaces and joiners this
replaced — made a long label one unbreakable token, and at an accessibility Dynamic Type size a
token wider than the column left the engine nothing to do but wrap it by character, rendering
"Product Design Team" as "Product Desig" / "n Team". A run that does break wears one dotted rule per
line fragment, and the mark is drawn only on the fragment carrying the run's first glyph — which is
also the only fragment whose rule starts past the mark's spacer. Copying
resolves all of it back to the sentence: the spacer and joiner come out, and a chip or a link
contributes the words it draws, never its target — which is what copying the App's own anchor text
yields. The mark is a channel's glyph in its `ChannelIconBox`
colors from `ChannelIconCatalog`, or an Agent's or human's avatar from `AvatarImageCache` over
`AvatarView`'s initials.

Two things drive relayout, and they are deliberately separate. The attributed body is rebuilt only
when its segments, text style, Dynamic Type size, or Bold Text setting change — attachments and
dynamic colors compare by identity, so handing the text view a freshly built but identical string
would throw its layout away on every SwiftUI update. A mark arriving asynchronously — avatar bytes,
or the one-time channel glyph load — changes no text at all, so it bumps a revision that repaints
without relaying out. Avatar presence is `AvatarImageCache`'s answer alone, never a per-view set:
the cache restores an evicted avatar from its disk bytes and only reports absence once those are
gone too, so a recycled row cannot flip a drawn avatar back to initials. Row height comes from the
representable's `sizeThatFits` at the proposed width, which is what `UIHostingConfiguration` asks
for inside the self-sizing transcript cells. Each text view retains up to four proposal-size results
until its attributed text changes. This avoids repeated TextKit measurement during SwiftUI's width
probes while still invalidating for content, Dynamic Type, and Bold Text changes. Reference-mark
revision is computed once per message body, rather than scanning every block for every block.
A long press belongs to the row, not the text: the text
view refuses its own long-press recognizers so `TranscriptListView`'s row press wins, leaving
double-tap word selection intact. The body carries an accessibility label naming each reference's
kind, and the text view's value is suppressed so VoiceOver reads the sentence once, as
`Agent reference, Marlow`.

A message is read when it has been on screen, not when its page loaded — the phone runs the web
App's rule rather than a mobile variant of it. `chat.markRead` carries the highest sequence the
viewport has actually shown, and nothing else moves the mark: a Chat opened and left at the top of
a long unread run stays unread until the reader scrolls down to the newest rows. The transcripts
answer that question from the substrate they already sit on — `TranscriptListView`'s flipped table
knows exactly which cells intersect its bounds, so `indexPathsForVisibleRows` is the phone's
`IntersectionObserver`. Visible ids ride the same once-per-runloop-turn sync as the near-newest
reading, for the same reason: mid-turn geometry describes a viewport that is still landing. Rows
sitting behind the header's or the composer's glass count, because glass is translucent and the
browser counts them too.

`ChatReadLedger` in `HausModels` is the rule as one pure value, and it owns four properties the call
order cannot be trusted to produce: a Chat's visible mark is a **high-water mark**, so scrolling
back into history never sends a lower sequence; one `(chat, sequence)` is **attempted once** while
it is in flight; a **failed** acknowledgement releases its claim without advancing the mark, so the
next visibility change or foreground retries it; and nothing acknowledges at all unless the app is
**frontmost**, the phone's reading of the web App's document-visible-and-window-focused gate.
Returning to active re-evaluates each open Chat's current mark. Reads still belong to the Chats on
screen alone: every mounted transcript reports what it is showing, including a Chat a pushed Task
covers, but only `openChatIDs` acknowledge. The Task pane shows no transcript, so a Task's chat
beside its conversation reports nothing and its mark stays put, while its pushes are held back. The durable `chat.read` event — which Server writes only when
the read moved and addresses to the reader alone — owns the `chat.list` refresh, exactly as the web
App's `useChatRead` does, so one acknowledgement produces one list refresh and unread counts remain
Server projections rather than local durable state.

Haus starts Google sign-in in `ASWebAuthenticationSession` by opening Server `/auth/start` with a
random state and an S256 PKCE challenge. The exact custom callback is `haus://sso-callback`; the app
checks the returned state, then exchanges the code directly with Cloudflare Access using the original
verifier and the HTTPS `redirect_uri` returned by `/auth/config`. It does not use a client secret.
`/auth/session` exchanges the Cloudflare bearer for a short-lived Haus AppSession and a rotating resume
token. The AppSession stays in memory and supplies every tRPC, SSE, voice, and attachment request.
Cloudflare access and refresh tokens plus the Haus resume token live only in the Keychain actor. One
refresh task renews each Cloudflare grant; the rotated refresh token is saved before concurrent callers
receive it. Haus renews its AppSession before its 60-second expiry and on foreground return. A user
change remounts the Store, so the previous user's snapshots and profile identity cannot carry across
accounts.

Sign Out is the Settings root's last group and confirms first. `HausStore.signOut()` stops SSE and
owns it: it clears the Keychain credentials, publishes local sign-out immediately, and best-effort
posts `/auth/logout` with the resume token and revokes the Cloudflare grant. A Keychain failure throws
and leaves the viewer signed in. It also drops the restored last-open Chat and empties the avatar image
cache (decoded and on-disk bytes),
the in-memory attachment decodes (`AttachmentImageMemory`: timeline thumbnails, viewer pages, staged
composer files), and the attachment disk cache; a load already in flight cannot repopulate any of
them. The auth boundary discards the Store's in-memory snapshots. On any session loss the auth
boundary dismisses the authenticated app's presented sheets before it swaps the root: SwiftUI
re-hosts a sheet whose presenter unmounts with fresh state, which flashed Settings back to its top.
If UIKit drops that dismissal's completion (a sheet mid-transition), the swap still runs after one
second. In Debug, an explicit
sign-out persists `haus.debug.explicit-sign-out`, so auto sign-in stands down across relaunches until
the human taps "Sign in to local Server".

## Native surface

The app shell, navigation, chat timeline, composer, and Tasks are native SwiftUI. An interactive
artifact may use an isolated web canvas inside a native route when the artifact runtime requires
browser APIs; that canvas would receive a narrow serialized contract and would not own authentication,
navigation, Server queries, or durable app state. A ```` ```page ```` page is the one such
canvas today (see the page cards above).

Corners come from one scale, `HausRadius`, beside `HausPlatformColor`: `inline` 4 for text-run plates
such as inline code, `small` 8 for compact controls, `medium` 12 for content inside a transcript or
list row (cards, code blocks, image tiles, press tints, the action list), `large` 18 for standalone
surfaces and floating banners, and `grouped` 22 for Settings sections, always `.continuous`
(`.haus(_:)`). `medium` is desktop's `--radius` ×2, `large` ×3 and `expandedComposer` ×5, read from the
generated `HausDesignTokens` (`bun run gen:ios-tokens`; see docs/plans/ios-desktop-parity.md#tokens). A surface takes its tier by role. A box forced to an exact side derives its corner
instead: an icon mark is `HausRadius.mark(side:)`, a third of its side, the Channel icon's shape, and a
box nested in a rounded surface is concentric with it (`HausRadius.nested(in:inset:)`). The composer's
own surfaces and portal keep their measured corners for now.

Settings are a sheet (`HausSheet.settings`, `SettingsSheet` on `HausRouter.settingsPath`), each
screen pushed onto the sheet's own stack. Unread is one disc, `UnreadDot`, on every row that carries it: Captain tiles,
Home's rows, Project rows, and Search. The phone never counts — a number a reader cannot act on is
not worth a chip beside the fact it repeats — so no surface here carries an unread badge. A channel's Chat
details sheet shows its Server description in an "About" section under the hero, the same shape as
an Agent profile's About, and shows nothing when the channel has none. The phone reads channel
descriptions but does not edit them; editing stays in the App. A Captain chat's
details sheet offers Captain Profile, which opens the one Captain profile sheet (below) in its place.

The Captain profile is one surface, `CaptainProfileSheet` (`HausSheet.captainProfile`, desktop
`captain-profile-modal.tsx`): a large sheet titled "Captain". Every entry point calls
`openCaptainProfile` (a tile or row menu, the Chat header's More, Chat details, Settings > Captains,
and the legacy `SettingsRoute.agent`, which hands off to it). The photo sits on top with a camera menu
(Choose Photo, Generate Avatar), the name is edited in place over the handle, then a `.plain` `List`
of `CellRow`s whose trailing value is the only trigger: Description and Conversation style push
`DescriptionEditorView` (280 and 2000 characters), Signature emoji pushes the emoji picker, Color,
Project and Machine are `Menu`s that apply as they change (`agent.setColor`, `agent.setHome`,
`agent.setMachine` behind a confirmation), Model pushes the runtime editor, and Created is a fact.
Name, Description, Conversation style and Signature emoji wait for the quiet Save. The toolbar's `…`
holds Stop, Restart, Start Fresh Session and Full Reset; Delete Captain is red text in the last row,
confirmed first. A Member sees every cell as a fact and no Save. Stopped claims and Automations stay
as rows under the cells. New Captain (`NewCaptainFormView`) uses the same layout and confirms with
Create Captain. A deep link
seeds the Settings sheet's navigation path, so the hub stays behind the pushed screen and the system
back button returns to it. The Settings
hub reads lightweight Server, Agent, member, and Computer projections; profile screens own focused
identity mutations; and long-form values use dedicated editors. Appearance is app-local presentation state and never creates or updates
Server state. Desktop-only operational surfaces remain out of the iPhone information architecture until
a concrete mobile workflow needs them.

The Swift client uses Apple's AuthenticationServices, Keychain, photos, camera, files, and Quick Look
frameworks. It does not carry a second web or JavaScript UI system.
