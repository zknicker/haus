---
summary: Haus App ownership, the desktop bridge as a cross-version contract, desktop web views, window cache handoff, sign-in, and reconnect without remounting.
read_when:
  - changing App data flow, routing, caching, settings, or Electron behavior
  - changing the desktop bridge, desktop web views, or window cache handoff
  - deciding whether behavior belongs in App or Server
---

# Haus App

Haus App is the React client in `apps/website`, running in a browser or in Electron. It talks only
to Haus Server and renders Server-owned state. It owns presentation, local preferences, the React
Query cache, optimistic rows, routing, and transient UI. Optimistic rows stay App-local until the
Server acknowledges them.

Agent and Computer availability come from Server-reported state. The App never probes local
processes, connects to a Computer or the runner, builds routing ids, or keeps a second timeline. An
offline Computer degrades the controls that need it and hides no synced data. React rules live in
[React](react.md).

Electron owns installation, window behavior, native credentials, and desktop updates. It is not a
local backend: product operations never go through Electron IPC.

## The desktop bridge is a cross-version contract

A packaged shell never bundles a renderer. It loads the App the hosted Server serves, so the shell
(S3 release feed) and the App (Server deploy) ship on separate channels, and any installed shell
can meet an older or newer App. The `window.hausDesktop` global the preload injects is a production
wire contract between them. Publish and install the matching desktop release before promoting a
Server that changes it. `apps/website/electron/preload.test.cjs` and
`apps/website/src/lib/desktop-bridge.test.ts` cover both ends.

Each website build writes its build id to `haus-app-build.json`, which the App polls on its own
origin. That detects the website actually deployed, rollbacks included, independent of the
release feed. The Server serves that file and every `index.html` with `Cache-Control: no-store`.

## Desktop web views

Web pages in desktop tabs ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)) are Electron
`WebContentsView`s. The App names and places them, and Electron keeps only the live pages
(`electron/browser-workspace*.cjs`). The split exists because native views paint above the DOM and
outlive React mounts.

- **Naming.** A tab's `viewId` is chosen by the App. `open` with a known id does nothing, so a
  remounted or relaunched tab restores by URL.
- **Layout.** The App sends the full list of placed views with their bounds. Unlisted views hide.
- **Covers.** A product overlay, a divider drag, or a tab drag covers the views with a captured
  still, because nothing in the DOM can paint above them.
- **Links.** A page's popup or `target=_blank` becomes an open request, and the App places the tab
  by [ADR 0046](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md). Chromium opens popups
  itself, so `window.opener` keeps working for sign-in flows.
- **Disposal.** The App closes any view no tab's history names, after a short grace so a view
  moving between windows is never destroyed in flight (`browser-view-sweep.ts`).
- **Tab drag between windows.** `electron/tab-drag-*.cjs` owns the cross-window half and
  `lib/desktop-tab-drag.ts` is its contract. A moved tab's views move with it, so pages keep their
  live session.

## Window cache handoff

Each desktop window is its own App instance with its own React Query cache. A window opened from
another one starts with a copy of its opener's cache, then refreshes. There are no prewarmed
windows.

`isShareableQuery` (`lib/query-cache-handoff.ts`) is the one rule for what is copied: settled tRPC
reads only. It skips App-local caches, `queryPolicy.volatileState` reads that a live subscription
keeps current, one-time codes, invitations, and execution journals. A cache over 4 MB is not handed
off. Electron's main process holds the copy in memory for that one window and drops it once
claimed, after 10 seconds, or when the Haus user changes. The new window hydrates only when the
copy's user matches its own, then invalidates without refetching, so data paints at once and every
read refetches on mount.

## Sign-in

The browser keeps its `AppSession` in memory and refreshes it through `GET /auth/session` with the
same-origin resume cookie: once 25 seconds before expiry, and when the page comes back online or
visible near expiry. There is no recurring auth poll.

In Electron, the main process owns the Cloudflare grant and the Haus resume token, encrypted with
`safeStorage`. It sends only the `AppSession` to each trusted window, and one main-process refresh
keeps every window on the same user. Renderers never store provider tokens. The packaged callback
is `haus://sso-callback`.

## Refresh and reconnect without remounting

The App keeps one tRPC client and provider mounted for the signed-in human. Token rotation
re-authenticates the open socket in place (`session.refresh`, [Auth](../api/auth.md#app-sessions-and-realtime)),
through the same client. A second client on the socket would collide on operation ids and delete a
live subscription. Credential rotation must not replace the provider, remount the Server shell,
clear drafts, or drop local presentation state.

Only a real identity change renders a newly keyed QueryClient, so the next identity cannot see the
previous one's cache. After a reconnect, each stream's restart and one App-wide pass reconcile
active queries from Server state while the cached snapshot keeps rendering
([Realtime](../api/realtime.md#recovery)).

## Window layout

The desktop window has one layout ([Desktop window layout](../features/desktop-window-layout.md)).
`hooks/shell/use-shell-variant.ts` stamps `data-shell-variant="band"` on the desktop root, and the
"Desktop window shell" section of `default-theme.css` owns its look.
