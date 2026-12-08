---
summary: Haus App ownership, hosted data flow, cache boundaries, and Electron shell responsibilities.
read_when:
  - changing App data flow, routing, caching, settings, or Electron behavior
  - deciding whether behavior belongs in App or Server
---

# Haus App

Haus App is the React client in `apps/website`. It talks to Haus Server through the hosted tRPC
client and renders Server-owned collaboration state. The same App runs in a browser or in Electron;
Electron owns desktop installation, window behavior (the menu bar and its shortcuts, window-state
persistence, focus dimming, history swipes, and the Dock unread badge), and desktop updates, not a
local backend.

Desktop browser pages are App-owned presentation with Electron-owned native page lifecycles. See
[Browser tabs](../features/browser-tabs.md) for navigation, session storage, and access boundaries.

The sidebar footer projects Electron's update state into the App: an available release
is clickable to begin its download, active downloads show determinate progress, and a downloaded
release becomes a restart action. Electron remains the state owner and replays its latest actionable
or in-flight status to every window; the App subscribes through the desktop bridge.

The App owns presentation state, local preferences, React Query cache state, optimistic compose
rows, routing, and transient UI. Server owns durable Chats, Messages, Tasks, members, Agents,
attachments, and Computer reports. Optimistic rows remain App-local until Server acknowledges the
mutation.

The App shell suppresses the browser or WebView's native context menu on non-actionable product
surfaces so browser commands such as Reload and Inspect do not leak into Haus. Product context
menus take precedence. Editable controls and selected text retain native browser edit commands;
the Electron shell replaces those commands with Haus's desktop edit menu.

Computer availability is displayed from Server-reported state. The App does not probe local
processes, construct execution routing ids, connect to Computer, or keep a second canonical
timeline. A Computer being offline degrades execution controls without hiding already-synced Server
data.

## Desktop Bridge Is A Cross-Version Contract

A packaged shell never bundles a renderer: it loads the App the hosted Server is
serving. The two therefore ship on independent channels — the shell through the
S3 release feed, the App through a Server deploy — and any installed shell may be
paired with an older or newer App. The `window` global the preload injects is a
production wire contract between them, not an internal name.

The supported desktop shell exposes `window.hausDesktop`, and the hosted App
reads that single contract. Publish and install the matching desktop release
before promoting a Server that changes this bridge. Older shells must be
replaced; they are not supported against the renamed contract.

Both ends are covered by `apps/website/electron/preload.test.cjs` and
`apps/website/src/lib/desktop-bridge.test.ts`.

Each website build embeds a unique build id and emits the same id in `haus-app-build.json`.
The App polls this same-origin file independently of the published release feed, so it detects
the website actually deployed, including rollbacks. Haus Server serves the marker and every
`index.html` response with `Cache-Control: no-store`. Reload keeps the current URL and loads the
deployed renderer; an existing window continues running its loaded code until the user reloads.

## Desktop Web Views

Web pages in desktop tabs ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)) are Electron
`WebContentsView`s that the App names and places; Electron keeps only their live pages
(`electron/browser-workspace*.cjs`). The bridge contract:

- **Naming.** A browser `TabLocation` carries a `viewId` the App chose. `browserCommand({ kind:
  'open', url, viewId })` creates that view if it does not exist and otherwise does nothing, so a
  remounted, reopened, or relaunched tab restores by URL. `open` without a `viewId` (App-window
  links) becomes an open request instead. Views carry no selection or order.
- **Layout.** `browserLayout(placements)` lists every view on screen (one per shown pane) with its
  CSS-pixel bounds; unlisted views hide. Each shown `BrowserTabPage` places its own view through
  `hooks/browser/browser-view-layout.ts`, which sends the whole list. `focused` marks the focused
  pane's web page: App-menu page actions (Reload, zoom, Find) act on it.
- **Covers.** Native views paint above DOM, so a product overlay over a page, a pane divider drag
  (`beginDesktopPointerDrag`), or a tab drag for its whole length, tear-off included
  (`features/shell/tab-drag/`), calls `coverBrowserViews()` and hides the view behind a captured
  still (`browserCapture(viewId)`, placed views only).
- **Links and focus.** A page's popup, `target=_blank`, ⌘-click, or Open Link in New Tab sends
  `onBrowserOpenRequest` (`openerId`, `background`); the App opens a new tab from the opener's tab
  by [ADR 0046](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md): a selected open is side
  content, so it lands in the right pane (right after the opener when the opener is there, the
  pane created in a one-pane window), and `background` asks for a background tab right after the
  opener, same pane.
  Chromium opens a page's popup itself, so it keeps `window.opener` (sign-in popups post their
  result through it) and outlives its opener as in Chrome; Electron names that live view and the
  request carries its `viewId`, which the new tab adopts. A page that closes itself
  (`window.close()`) leaves Electron and sends `onBrowserClosed(viewId)`; the App closes the tab
  showing it. A view taking key focus
  sends `onBrowserFocus(viewId)` and the App focuses that tab's pane. Keys pressed inside a page act
  on that page.
- **Disposal.** `BrowserViewsProvider` closes every view no open tab's history names, so views of
  closed tabs and trimmed entries are destroyed; Server switch resets the workspace.
- **Window commands.** File > New Tab (⌘T, the new tab page) and File > Close (⌘W) arrive as
  `onNewTabRequest` / `onCloseWindowRequest` and act on the focused pane; closing the window's last
  tab calls `closeWindow()`. ⌘⇧T, ⌘1–9, and Control-Tab arrive as `onBrowserShortcut` or the
  renderer's own keydown. `openWindow(route)` seeds a new window's first tab from `route`
  (`electron/window-routing.cjs` allows only Server and known App routes).
- **Tab drag between windows.** `electron/tab-drag-ipc.cjs` and `tab-drag-session.cjs` own the
  cross-window half of a tab drag (`lib/desktop-tab-drag.ts` is the contract). Every window
  reports its band (`tabStripReport`). The pressing window opens the session (`tabDragStart`),
  keeps the pointer for the whole gesture, and alone ends it (`tabDragEnd`). The window a tab
  rides detaches it (`tabDragDetach`) once it is pulled off the band. Electron then follows the
  cursor at ~60Hz with a floating window: a new hidden window that claims the tab synchronously
  (`tabDragClaim`), or the source window itself when the tab was its only one. Over another
  same-Server window's band, Electron sends `attach` and relays the cursor (`onTabDrag`). A moved
  tab's web views go with it (`browser-workspace-ipc.cjs` `transfer`), so pages keep their live
  session and history; the App's later `open` for that view finds it and never reloads. A window
  always hears of the tabs (`attach`, or `restore` to the pressing window on Escape) before their
  views arrive, and the App closes a view only after no tab has named it for a short grace
  (`browser-view-sweep.ts`), so a view in flight is never destroyed. A window at its web view
  limit refuses the tabs; they keep floating. Tabs riding in from another window are a preview
  there, not viewed, until the drop. A
  pressing page that crashes, navigates, or closes, or a closed window the drag involves, ends
  the session without undoing it. If the pointer up never reaches the pressing window, losing
  pointer capture drops the tab where it is.

## Window Cache Handoff

Each desktop window is its own App instance with its own React Query cache. A window opened from
another one (File > New Window from a focused window, `openWindow(route)`, or a tab tear-off)
starts with a copy of its opener's cache, then refreshes normally. There are no spare or prewarmed
windows.

- **Ask.** `createWindow({ opener })` in `electron/main.cjs` calls
  `electron/query-cache-handoff.cjs`, which sends the opener `desktop:query-cache:request`. The
  opener's `HausServerProvider` answers with `packQueryCacheHandoff` (`lib/query-cache-handoff.ts`):
  TanStack `dehydrate` of settled tRPC reads plus the Haus user id.
- **What is copied.** `isShareableQuery` is the one rule. It copies successful tRPC queries only.
  It skips App-local caches such as update checks, and it skips reads that opt
  out of mount refetch (`queryPolicy.volatileState`), because a live subscription keeps those
  current. It also skips one-time-code and invitation reads, and execution journals. Activity-log execution
outlines live under App-local keys, so a new window reads its own in one request. A cache over 4 MB (JSON estimate) is
  not handed off at all.
- **Carry.** IPC structured clone carries the copy as is, so no transformer is involved (the tRPC
  link has none). Main holds it in memory for the one new window and never writes it to disk. Main
  drops it once claimed, after 10 seconds, when the new window closes, or when the signed-in
  Haus user changes or signs out (`native-auth.cjs` `onSessionChange`).
- **Use.** The new window claims the copy synchronously (`queryCacheClaim`) when its
  `QueryClient` is created, before first render. It hydrates only when the copy's user matches
  this window's Haus user from the AppSession main holds in memory and exposes synchronously to
  new windows.
  It then invalidates everything without refetching, so the data renders at once and every read
  refetches when it mounts. Realtime subscriptions take over from there.

## App Sign-In

The browser keeps its Server-issued `AppSession` in memory. It reads and refreshes the short-lived
session through `GET /auth/session` with the same-origin resume cookie, one shot 25 seconds before
the access token expires and when the page returns online or becomes visible with a missing or
near-expiry session. A refused socket session also causes one refresh attempt. There is no recurring
auth poll. The Server owns the `HttpOnly` resume cookie; the App does not persist the access token.
Browser sign-in starts at `/auth/start` and returns to the requested App path.

Electron's main process owns the Cloudflare OAuth grant and the rotating Haus resume token. It
encrypts those credentials with Electron `safeStorage`, restores the current `AppSession` before the
renderer paints, and sends only that `AppSession` to each trusted window. A single main-process
refresh writer and timer keep every window on the same user; renderers never store provider tokens
or the resume token. The packaged callback is the exact `haus://sso-callback` URI; unpackaged local
development uses a one-use loopback callback.

The desktop bridge is covered by `apps/website/electron/native-auth*.test.cjs` and the App session
store by `apps/website/src/lib/app-auth-session.test.ts`.

## Window Layout

The desktop window has one layout ([feature](../features/desktop-window-layout.md)); there is no
setting, and a stored `haus.shell.variant` from the retired picker is ignored.
`hooks/shell/use-shell-variant.ts` stamps `data-shell-variant="band"` on the document root in the
desktop shell (null on the web); the "Desktop window shell" section of `default-theme.css` owns its
look, including the Codex tab values, `features/shell/window-band.tsx` is the window band and
`features/shell/shell-rail.tsx` the icon rail. `electron/main.cjs` seats the traffic lights once at
window creation. The web keeps its column topbar, with the rail running full height beside the
sidebar.

## Session Refresh And Reconnect

The App keeps one tRPC client and React provider mounted for the signed-in human. AppSession access
token rotation re-authenticates that client's open websocket in place (`session.refresh`, see
[Auth](../api/auth.md#socket-sessions)); only a Haus user/session change or a refused refresh reconnects,
and the reconnect reads fresh connection parameters and resumes pending subscriptions. The refresh
goes through that same client (`lib/haus-connection.ts`, `context: { socket: true }`), never a
second client on the socket: the socket keys requests by the client's operation id, so a second
client's call would replace and then delete a live subscription with the same id. Credential
rotation must not replace the tRPC provider, remount the Server shell, clear composer drafts, or
discard other local presentation state.

A genuine human identity change renders through a newly keyed hosted QueryClient and provider so
the next identity cannot observe the previous identity's cache or local presentation state. After a
websocket reconnect, each event stream's restart and one App-wide pass reconcile active durable
queries from Server state, each read exactly once, while their cached snapshot continues rendering
([Realtime](../api/realtime.md#recovery)).

React ownership and event rules live in [React Conventions](react.md).
