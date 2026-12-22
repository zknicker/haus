---
summary: React ownership and implementation conventions for routes, features, hooks, components, shell composition, forms, and realtime subscriptions.
read_when:
  - changing React file layout, shared UI ownership, frontend hooks, or presentation helpers
  - changing route structure, loading behavior, hooks, or component boundaries
  - reviewing React data ownership, Suspense usage, or presentation state
---

# React

Before changing React structure, behavior, data flow, or state, use the
`architect-react-features` skill alongside this doc.

## Change Workflow

1. **Trace ownership before editing.** Use `architect-react-features` to locate
   the route boundary, data reads, mutations, subscriptions, local state,
   effects, props, optimistic state, and cache owner affected by the request.
2. **Select composition rules when the component contract changes.** Use
   `vercel-composition-patterns` when changing component APIs, props,
   providers, context, shared state, reusable UI, or render variation. Read
   every matching rule from that skill before choosing the new shape.
3. **Complete the product change.** Delete the replaced path; finish the
   requested behavior and cleanup.
4. **Audit the completed diff before verification.** Reapply the relevant skill
   audits. Confirm that data-aware leaves use focused hooks, props describe
   identity or genuine render variation, context owns shared UI behavior,
   effects synchronize external systems, variants are explicit, and cache
   updates have one owner.
5. **Verify after the architecture is settled.** Use
   [Change Routing](../operations/testing.md#change-routing) to select the
   smallest proof from the completed diff.

Lift state or introduce a provider only when sibling regions genuinely share
UI behavior or one external lifecycle. Composition guidance does not override
Haus's data ownership: durable server state stays in React Query, data-aware
leaves call focused hooks, and context does not distribute a fetched data
graph.

## Ownership

The frontend is organized by capability:

| Area | Owns |
| --- | --- |
| `routes/` | Thin route entrypoints and route-level boundaries |
| `features/` | Page and workflow composition plus feature-local state |
| `commands/` | Global command definitions grouped by product capability |
| `components/` | Reusable presentation owned by a product capability |
| `hooks/` | Reusable data, mutation, and event capabilities |
| `lib/` | Non-React formatting, view models, and boundary adapters |

Promote reusable chat, Agent, task, reminder, or stats code to its matching
capability. Avoid generic `shared`, `common`, `helpers`, and `misc` buckets when
a product owner exists. Prefer short names scoped by folders.

Presentation contracts belong to the App capability that renders them. Server
adapters project first-party `@haus/api` results into those contracts at the
feature boundary. App components and presentation helpers must not import a
Server router or transport-specific response type merely to share a row, actor,
composer, or drawer model.

## Routes

### Loading and navigation

`ActivationFrame` lives above `RouterProvider` and owns the activation chrome and animated ghost.
`ActivationShell` portals only step content and topbar slots into that frame; portals retain the
calling screen's auth/query context. Do not put another ghost in a loading or setup branch, key the
frame by identity/route, or hide it with `display: none`, which resets its animation clock. The frame
uses scene presence to control visibility and interaction, without copying query data into context.

Only a desktop window with no opener shows the ghost: the launch window, or one reopened from the
Dock or ⌘, after every window closed. A window opened from another one (File > New Window,
`openWindow(route)`, tab tear-off) gets `--haus-opened-from-window` in its renderer argv
(`openerArguments` in `electron/window-routing.cjs`); preload exposes it as
`openedFromWindow`, and the frame paints its bare ground until content arrives. Electron restores no
extra windows at launch, so there is no multi-window restore case.


Keep the destination shell mounted while its first snapshot resolves. An unresolved query is not
an empty collection: reserve a neutral data region until the query settles, and show an empty state
only after a successful empty result. Keep surrounding navigation and page structure mounted, but
do not add loading decoration for ordinary fast reads. When cached data exists, keep it visible
through background refreshes instead of replacing the page with a loading state. Durable synced
queries should use the shared synced-snapshot query policy so ordinary back-and-forth navigation
reuses the latest local snapshot while realtime invalidations refresh it.

Profile loading follows the same rule. Human profiles reserve identity facts and load Created
Agents independently. Profile settings keeps Identity rows and Account actions visible while
the member directory resolves, with identity inputs disabled until the real member arrives.
Computer profiles reserve their named sections during the first roster read. The Captain panel
stays blank while its Agent loads; then its header paints, and each Overview section (Blocked,
Crew, Setup, Drive) hides until its read lands and stays hidden when empty.

* Keep route files thin.
* Pages do not use `React.lazy` or `Suspense` for their code: a lazy component shows its fallback
  even when its code is loaded, and React then holds that fallback for 300 ms. A page's code is a
  `loadedModule` (`lib/loaded-module.ts`), read with `useLoadedModule`, which renders loaded code in
  the first commit and `undefined` until then.
* Draw a page, or a section that would push what is below it, once its reads are in:
  `useReadsLanded(...)` (`lib/use-reads-landed.ts`) is false until every read has settled once and
  stays true through later refetches. Until then the region is blank. Leave reads that wait on a
  Computer or GitHub out of it, and hold their place instead, so no page waits for them.
* A control never states a value it has not read. Leave a picker out, or blank, until its list is in;
  "No repo" and "No Machine" are answers, not loading states.
* Keep primary page content mounted during background refreshes.
* Keep the authenticated Server shell mounted across AppSession refresh and
  websocket reconnects. Transport credentials and connection generations must not
  become React keys. Only a genuine human identity change may clear hosted query
  ownership or replace the authenticated surface; key that identity-owned provider
  by the known Haus user id rather than clearing a shared cache after render.
* Load primary destination frames with the authenticated Server shell through
  `server-route-shells.tsx`, itself a `loadedModule` (`serverRouteShells`) that the window router's
  loader imports; child routes render its frames synchronously instead of using router `lazy`
  callbacks, so destination chrome never waits for an import or an asynchronous route callback.
  `server-route-modules.ts` names the code of every page, split into its own chunk, and the shell
  loads all of it right after the start.
  Channel and existing DM rows warm Chat detail, paginated history,
  and engagements on hover, keyboard focus, or press; Captain, Task and Issue rows warm their pages
  on hover the same way. Once the shell is idle, `use-idle-warming.ts` reads what each page draws
  first, two at a time and only when uncached: the main pages, unread and recently active Chats with
  their Captain panels, Settings, then the newest Tasks. A page's list of reads
  (`hooks/servers/page-reads.ts`) must match the reads it gates on, or its first open waits.
  `AgentProfileLink` warms the Agent profile's reads the same way
  (`use-preload-agent-profile.ts`). Preloads use the mounted query's options and cache,
  retain loaded history pages, and respect realtime invalidation. An implicit
  DM only warms route code; navigating or preloading must not create a Chat.
* Sidebar rows and `AgentProfileLink` navigate on a plain primary mouse press
  (`usePressNavigation`) and swallow that press's click. Keyboard, touch,
  right-click, and modified or middle clicks keep the link's click path.
* Treat empty synced database results as valid rendered states.
* Keep `/s/*` on the Haus Server route tree. It may mount Server hooks and
  Computer-backed capability surfaces, but it must not invent direct execution
  runtime routing or use Electron IPC for product data.

## Shell

* `ServerLayout` owns the stable `AppLayout` scaffold, the always-shown icon
  rail beside it (`ShellRail`, filled by `CapyRailSections`, Settings and
  `CapyAccountMenu`; hiding the sidebar never hides it), and one persistent
  `ShellSidebar` led by `CapySidebarHeader` (Search, and the New menu that owns
  the create dialogs). The web reserves a titlebar strip at the top of the
  sidebar, held by `SidebarTitlebarStrip`; the desktop hides it under its window
  band, and where the Haus ghost sits is the sidebar's one platform fork. On the web the mark
  leads that strip, where a product's wordmark would sit, and the Inbox row
  wears the inbox glyph like every other navigation row. On the macOS desktop
  the traffic lights already lead the strip, so the mark stays on the Inbox
  row and the strip carries nothing of ours. On the web the strip's mark is a link to the
  Inbox — the way home a wordmark in a product's corner is, with no hover
  treatment and a real tab stop — and the ghost inside it stays `aria-hidden`
  so the link carries the name. That name is "Haus", the product mark and the
  breadcrumb's leading crumb, not its destination: the Inbox navigation row
  sits just below it with the same href, and two adjacent tab stops named
  "Inbox" is one name too many.
   the Inbox row's own mark on the macOS desktop
  is the row's icon and nothing more. Either way the mark carries a slowly
  drifting mesh gradient that moves a little faster while any Agent is
  working.
  `ShellSidebar` resolves the surface once from the `macos-electron` class
  `main.tsx` stamps on the root (`resolveSidebarSurface`) and publishes it as
  context (`useSidebarSurface`); `shell.css` forks on the same class, and
  nothing else reads it. The footer holds only the desktop update status;
  Settings and the account live at the foot of the rail.
  A sidebar page's first navigation row is offset by half the shared
  `--app-shell-band-height` band — Inbox in chat navigation, the back-to-chat
  row elsewhere — so its midline meets the content topbar's across the divider
  while the menu's own pitch continues underneath; the row keeps HeroUI's own
  height, fill, and end padding. The column starts below the titlebar strip on
  every surface, and the strip plus that offset is the navigation's clearance under
  them, so the lead row's midline sits one strip below the content topbar's
  everywhere, by construction. Only the strip's value is declared per platform
  (`--app-shell-titlebar-inset`, `shell.css`); the web currently takes the same
  one. The Inbox page fills the band like every other routed
  destination (see the page band below), and nothing at the trailing end. Its column is stock,
  so the greeting opens under the band at the page's ordinary top inset on
  every surface; on desktop each tab's page keeps that band at the top of its pane,
  under the tab rows. Switching,
  creating, and joining Servers live under Settings → Servers, not in the
  sidebar. Sections compose `ShellSidebarPage` slots; route state
  selects one slot without replacing the sidebar root, and non-chat pages
  render a shared back-to-chat row. The sidebar is persistent — every routed
  destination, search included, keeps it mounted.
  Returning to Chat resolves the remembered valid Chat directly instead of
  rendering the Server entry redirect between section destinations.
* `ShellSidebar` mounts only the active page descriptor. Left-sidebar changes
  are navigation, not disclosure, so they are instant and inactive page controls
  never enter the accessibility tree. Routes that add or remove the contextual
  left sidebar also reflow immediately; right-side chat panes retain their own
  open and close motion.
* Every content surface fills its topbar with one **page band**
  (`features/shell/page-band.tsx`), composed from slots:
  `<PageBand><PageBand.Trail crumbs current /><PageBand.Nav>…</PageBand.Nav><PageBand.Controls>…</PageBand.Controls></PageBand>`
  (plus `PageBand.Center` for Search's field; `Nav` is the page's own views, Issues' and Tasks'
  view tabs). Pages portal into the topbar through
  `PageTopbar` (`shell-topbar.tsx`); raw `PageTopbar` users (a Device's, Project's or
  connection's ••• menu) get the same placement as `PageBand.Controls`.
  * **Web:** the shell renders one `ShellTopbar` band row over the main column. The trail always
    reads Haus › section › … › page: "Haus" links to the front page, every crumb but the last is
    a destination, the current page is the unlinked end, and a trail deeper than three crumbs
    folds its middle into one menu (`band-trail.ts`). Inbox, Tasks, Activity, Search, and Files
    are sections (Haus › Tasks); a Task reads Haus › Tasks › title; a Settings record reads
    Haus › Settings › page › record, the member crumb wearing its face. A top-level Settings page
    draws no trail: the rail's current row, the page title and the tab already say where you are.
    The band carries no page glyph and no title apart from the trail.
  * **Desktop:** the title bar is window chrome only (traffic lights, Back and Forward, the
    sidebar toggle, tabs, New tab, the chat or Task panel toggle). Each tab frame renders its own
    `TopbarProvider` and `ShellTopbar` at the top of its content: the **page header row**
    (`.page-header`), the sidebar header row's height, so its midline meets the Search field's.
    It collapses while its page leaves it empty, as on a chat. The tab names the page, so
    `PageBand.Trail` renders nothing unless the page climbs its own hierarchy with it
    (`navigates`, Drive's folders, a Drive file's area). A navigating trail always renders there,
    even at the section itself, and starts at the section, not Haus (`BandBreadcrumbs`
    `home={false}`): "Drive", "Drive › Captains › Tiny". `Nav` leads the row and `Center` and `Controls` follow. The web
    has no room for `Nav` beside its trail, so there the page draws its view tabs at the top of
    its body instead. Settings records drop their trail: the Settings rail's section rows are the
    way back.
  * A chat is the one exception: on the web its band is its identity row (`SectionHeader`), and
    on desktop it has none. Embedded surfaces use `SectionBar`.
* Back and Forward are the shell's, never a page's (`features/shell/history-buttons.tsx`). On
  the web they lead `ShellTopbar` on every surface, chat included, and step the browser's
  history (`useWebHistory`): each is enabled while the neighboring entry is an App page
  (`/s/…`, `appHistorySteps`; Navigation API, else React Router's entry index for Back). On
  desktop one pair serves the window: it sits in the window band's lead over the sidebar, right
  of the traffic lights and just short of the sidebar's edge (beside the traffic lights when the
  sidebar is hidden), so it holds one place over a full-height chat and every other page and the
  tab rows keep their position. It steps the focused pane's selected tab through
  `stepPageHistory` (a web page's own history first, then the tab's) and re-reads on focus and
  tab switches (`WindowHistoryButtons`, `usePaneHistory`, `paneHistorySteps`). With two panes
  the unfocused row's selected tab reads muted (`data-focused` on `WorkspaceTabStrip`), so it is
  clear which pane they act on. Web pages and the new tab page carry no Back or Forward of their
  own.
* **Desktop tabs route per tab** ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)).
  The window's hash router keeps only the Server shell (`/s/:slug`). Each tab's history lives in
  the tabs reducer (`hooks/desktop-tabs/`, owned by `DesktopTabsProvider` and its controller,
  persisted per window and Server), and `DesktopTabFrame` renders the shared page table
  (`server-page-routes.tsx`) under `IsolatedTabRouter` (`features/shell/tab-router.tsx`), a
  controlled `<Router>` per mounted tab nested inside the window's data router. It resets React
  Router's outer contexts (`UNSAFE_*`), so every page's `useLocation`, `useParams`, `useNavigate`,
  `<Navigate>`, and `<Link>` act on its own tab without call-site changes; `tab-router.test.tsx`
  guards that nesting across `react-router-dom` upgrades. A patch keeps `useNavigate` (and so
  `setSearchParams`) stable across a tab's navigations, as it is under the web's data router
  (`tab-router-stability.test.tsx`, [Dependency Patches](../operations/dependency-patches.md)). Panes are geometry only: every mounted
  frame renders in one `DesktopTabLayer` over them, keyed by tab id in id order and never
  reparented, and CSS positions each frame over its pane's rect (`use-pane-rects.ts` publishes the
  rects as custom properties from a ResizeObserver, so a divider drag re-renders no tab).
  `placeTabs` (`desktop-tab-placement.ts`) decides which tab shows over which rect; during a tab
  drag it previews the drop's `move` without dispatching it, and frame presence separates
  `visible` (the Activity) from `shown` (committed, counts for unread). Hidden tabs render in
  `<Activity mode="hidden">`: DOM and state stay, effects tear down. A component whose effect
  builds DOM from props (the composer's ProseMirror view) must rebuild from the latest props, not
  its first ones.
* Navigation follows [ADR 0046](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md), with
  the surface deciding the verb. Inside a page, `replace` and a push to the same page key
  (`tabPageKey`) stay in the tab; a push to another page is an **Open** (`openPage`). A place is a
  selected tab after the source in the source's pane, reusing only another tab in that pane
  already on that page, and never splits. Side content (`opensBeside`: web pages, `artifacts/…`,
  `files/…`) opens in the right pane, creating it, reusing a right-pane tab on that page, and
  stacking after the source when the source is in the right pane. A sidebar row's Open on the
  right (`openOnRight`) is the person's explicit split. Window chrome —
  the sidebar and command menu — is bound to the left pane's selected tab, so its pushes are a
  **Go** that navigates that tab in place, and its selection reads that tab's location. Settings
  is a window singleton. A modified click's intent (background or selected new tab beside the
  source, same pane, never reused) is captured synchronously at click time and passed explicitly
  to the navigation, so it survives an `await`; paths outside the current Server escape to the
  window router. Server-wide durable events (`ChatEventListeners`)
  keep caches fresh for every tab. The window hash mirrors the focused tab
  (`history.replaceState`) and only seeds a window with no stored tabs.
* Page code reads tab presence, not the window: `useTabPresence()` (`shown`, `focusedPane`)
  gates mark-read and window-level key handlers; the web default is always shown. Presence
  flips on every tab or kept-view show and hide, so a reader that needs only the tab id uses
  `useTabId()`, and a large view puts its presence read in a leaf (`ChatReadState`). Desktop-only
  openers (`useDesktopPageOpeners` for chat Attachments and artifacts) are null on the web, where
  the chat's side panel (`useChatFilesPane`) hosts them. A Task opens its own page
  (`features/tasks/task-page.tsx`, route `tasks/:taskKey`) on both, except a plain open inside
  a Captain chat: `CaptainTaskOpenerContext` routes it to a Task tab in the chat column
  (`features/captain-tabs/`, open tabs in a per-Captain external store), which renders the same
  `TaskPlace` without the Task panel. A page that can be a
  tab renders host-agnostically (no outlet context from outside its tab router) and works at
  420px. Native web views and their placement belong to `BrowserViewsProvider`
  (`hooks/browser/`); a divider drag covers them (`beginDesktopPointerDrag`), and so does a tab
  drag for its whole length (`features/shell/tab-drag/`: a pure step machine, `stepTabDrag`, run
  by an engine that paints the dragged tab at the pointer outside React; rows re-render only when
  its slot changes and slide their tabs into place with FLIP, `use-row-flip.ts`).
* The chat route keeps its five most recent chat views mounted and effect-alive
  (`KeptChatViews`, `features/servers/chat/kept-chat-views.tsx`), stacked in one grid cell, so a
  revisit is a CSS reveal in the next frame, not an `<Activity>` reveal that re-runs every effect.
  A hidden view is `content-visibility: hidden`, invisible, `inert`, and `aria-hidden`; it holds
  the route it last saw while shown (`HeldRoute`), and its presence reads not shown. Because its
  effects keep running, anything that used to ride a remount gates on presence instead: render
  differences read `useTabPresence().shown` in a leaf (window title, visible-sequence reporting,
  typing streams), and imperative work reads `useViewShown()` (`hooks/desktop-tabs/view-shown.ts`):
  window listeners and animation loops check `isShown()` when they fire, and reveal-time work
  (composer focus, side pane sync to the route, pending message reveal) runs from
  `useViewShownChange`. A hidden view's queries stay observed, so it re-renders on its own chat's
  events and reads fresh at reveal, except message entities: `KeptChatPresence` provides
  `ChatMessageSubscriptionContext` false, so its rows hold no `chat.message` observers and
  fetch invalidated entities on reveal. `kept-chat-view-invariants.test.tsx` pins each gate.
* The chat transcript renders a window of its rows (`features/chats/transcript-render-window.ts`,
  `chat-transcript-row-slot.tsx`), so a chat switch costs the rows on screen, not the transcript's
  length. Every row keeps its `@shadcn/react` scroller item in the DOM; a row outside the window
  is an empty placeholder at its estimated height with no `messageId`, so the scroller never
  reports it as seen (read tracking counts rendered rows only), anchors to it, or restores to it,
  and it carries `overflow-anchor: none` so native scroll anchoring holds a rendered row instead.
  The window opens on the rows that fill `window.innerHeight` at the end, or around the row the
  scroll memory will restore (`getRememberedChatScrollPosition`). Scroll memory saves the visible
  message within a grouped turn and repeats the restore on the transcript’s first resize, once
  the initial row heights have settled. After the opening layout, rows join and never leave:
  placeholders render as they come within a viewport of the visible range (one
  `IntersectionObserver` rooted at the scroller), new rows render beside rendered ones, an older
  page that reaches a rendered top renders its last viewport of rows at once so the prepend
  restore measures real heights, and a reveal (`useChatMessageNavigation`) renders the rows around
  its target before it finds the element (`renderMessage`). Day dividers always render and carry
  no `messageId`: an older page from the same day slides in under the divider, which keeps its
  place, so a divider anchor would hold still while the rows under it moved. TanStack Virtual's
  absolute positioning is deliberately not used: the scroller's prepend detection, scroll
  restore, visibility tracking, and native anchoring all work on in-flow direct children, and a
  previous virtualizer needed ~900 lines of scroll control to replace them.
* Routed destinations render their content inside one `PageColumn`, which owns
  the page gutter, max width, and the rhythm between sections. It encodes
  HeroUI's page idiom (`mx-auto flex w-full flex-col gap-8` plus page padding)
  against the generated `--spacing` token, so a design-system change rescales
  every page together. Every destination shares its one `max-w-6xl` measure —
  per-page width variants made sibling pages visibly different widths one
  click apart; do not reintroduce them or a call-site `max-w-[…]` override.
  Settings is the one exception, and it has exactly one measure:
  `SettingsPageColumn` narrows the column to `max-w-212` (~795px) on every
  settings page, rows and tables alike, so sibling settings pages never change
  width one click apart. It is a step of `--spacing`, so it rescales with it,
  and it measures the content box, so the gutter never narrows a settings card.
* Two shapes mean a HeroUI component is being replaced rather than composed:
  a layout element dropped straight into a compound header or footer, and a
  `className` that cancels a component's own padding or gap. Both typecheck and
  both produce real visual bugs — a `Form` wrapped around `Drawer.Header`/`Body`/
  `Footer` unpinned the footer; a flex row inside `Modal.Header` stranded the
  icon, because that header stacks Icon over Heading over one muted line; and
  `<Card className="gap-0 p-0">` is how a whole parallel settings row kit began.
  Both are enforced by the repo's Oxlint rules in `scripts/lint/haus-rules`
  (`haus/heroui-compound-children`, `haus/heroui-dialog-form`, and
  `haus/heroui-spacing-override`, whose allowlist in `oxlint.config.mts` names
  each exception's reason). Neither sees a `className`
  built through `cn()` or a variable, so read the component's anatomy before
  reaching for a wrapper.
* One Settings page groups its rail as **You** (Profile, Preferences, Appearance,
  Notifications, Shortcuts, Servers), **Captains** (Models, Git, Skills,
  Connections; Git states what is built today as facts, with no controls: the Captain `haus/` branch prefix and commit author, with links to GitHub and Repositories; Connections lists MCP connections only), and **Haus** (General, Members, Projects, GitHub, Repositories, Devices, Usage, then Archived
  chats). GitHub holds the Server's GitHub connection and Haus GitHub App installations (a GitHub
  connection's old `settings/connections/:id` address redirects there, keeping `?github_setup=`);
  Repositories is the Server's repo list, added by name; a Device's page holds its Repos folder
  and linked checkouts. Shortcuts is generated from `features/shortcuts/shortcut-registry.ts`,
  which its test holds to the real key handlers. Which Servers you belong to is about you, so switching, creating,
  and joining sit in the personal scope. Archived chats is a
  settings page like the rest (`/s/:slug/settings/archived`); the old
  `/s/:slug/archived` address redirects there. Browser controls live on each
  Computer; the former Browser URL redirects there. Back is a stock
  `Sidebar.Group` inside the same `Sidebar.Content` as the settings rows. It returns to the page
  Settings was opened from (`features/shell/use-settings-return.ts`), or to the last chat when
  Settings was the first page loaded.
  `features/settings/layout/navigation.ts` is the source of that grouping and
  `navigation.test.ts` guards it. File new settings by who they affect: the
  reader, the shared Server, or a Computer. A setting whose subject
  is you belongs in Preferences even when it is reached through a Server-scoped URL
  (Settings is mounted under `/s/:slug`, so device and user settings repeat per
  Server; that is a known wart, not a licence to file them under Server).
  Page titles match their sidebar labels, including Server and Skills. Computer
  titles use the same Computer name as the sidebar; health belongs in metadata.
* **A Captain opens as its chat with the Captain panel; a human is a record in Settings.**
  The panel ([specs/agent-panel.md](../../specs/agent-panel.md), `features/agent-panel/`) sits
  beside the transcript inside the chat surface on both platforms. Its subject is "this chat's
  Captain" (`agentPanelSubject`), its open state, tab, and drill-in persist per subject in a
  small external store, and one function maps a Captain to the chat it opens
  (`captainChatRoute`). The retired `/s/:slug/agents/:agentId/:section` address
  (`routes/app/agent-page.tsx`) sets the panel view and redirects there; the old
  `settings/members/agents/…` addresses still chain into it. Humans stay roster records under
  Settings → Members at `settings/members/humans/:userId`.
* **One command opens a Captain.** Every surface — transcript avatars, Agent chips, the Inbox's
  live Agent rows, the chat-rail and DM menus, the Computer page's Agent table, Settings →
  Members — calls `useOpenCaptain` (`hooks/agents/use-open-captain.ts`): it opens the panel on
  Overview or a named drill-in, then pushes the Captain's chat, which the desktop tab router
  places like any link. The opener keeps one identity across navigations; a transcript calls it
  once and hands it to its avatars through the render context (`openAgentProfile`), so rows
  never read the router. Real links use `AgentProfileLink`, which keeps the chat's href and
  routes its click through the same command. Hover shows the Agent hover card.
* Usage is a dashboard, not a member. It is the Settings section
  `/s/:slug/settings/usage`, so the settings rail stays while you read it.
  The Agent tile and Computer detail build filtered links with `usageRoute`;
  the rail and command palette reach it as an ordinary settings section.
  There is no shell-level `/s/:slug/usage` route.
* A preference is a row with a control, not a page. Mode and Theme are `Select`s in
  Preferences, not window mockups on a route of its own — a value with
  three options does not earn a destination, and it has to survive that list
  growing. Give a preference its own page only when it has state to show beyond
  its own value.
* Settings-style surfaces compose stock Pro parts, not a local row kit — the
  `SettingsSection`/`SettingsGroup`/`SettingsItem` kit that used to sit in
  `features/settings/layout/` is gone, and `settings-page-header.tsx` now holds
  only `SettingsPageHeader`. That kit was a parallel implementation of
  `ItemCardGroup`/`ItemCard` and drifted from them on heading size, row padding,
  and left edge; every surface it served (agent profile, human directory,
  created agents) is stock now. Do not reintroduce one. A
  section is `ItemCardGroup variant="transparent"` with `Header`/`Title`; a row
  is `ItemCard` with `Content`/`Title`/`Description`/`Action`, separated by
  `Separator`; tabular data is `DataGrid` with a typed column array. The
  Computer overview (`features/computers/`) is the worked reference for all
  three. `ItemCard.Action` is intrinsic-width, so a row never declares a
  trailing-column width; a wide control carries its own measure.
  `features/settings/layout/settings-text.tsx` holds the only two roles
  `ItemCard` has no slot for — a read-only value and a row's action error.
* A dialog or drawer body is the same row kit, not a stack of labeled form
  fields. `Modal.Header`/`Drawer.Header`/`Sheet.Header` carries an icon, the
  name, and one muted line; everything the surface reports or changes below it
  is `ItemCardGroup` sections of `ItemCard` rows. A fact is a title plus a
  `SettingsFact` in `ItemCard.Action`; a row that acts carries one small button
  and nothing else, so the body never grows a second button style beside the
  footer pair. Prose that is read once — what a profile is, what a caller does
  with a URL — sits behind a ghost info-icon `Tooltip` next to the row title,
  and `ItemCard.Description` is kept for the one clause a destructive row owes
  the reader. A failed action is `SettingsRowError` at the end of the body, not
  a boxed `Alert`: an Alert outweighs every row it sits under.
* Controls sit at the altitude they act on. A page-level action goes in the
  page band's `PageBand.Controls` (the page header row on desktop); a control
  scoped to one section rides in that section's `ItemCardGroup.Header`; a
  control acting on one row lives in that row's `ItemCard.Action`.
  `SettingsPageHeader` carries the title and, where a page needs one, an
  `action`; it takes no description. A page about one record uses
  `RecordHeader` instead (`features/settings/layout/record-header.tsx`): its
  mark, title, `info` tooltip, `meta` line, `action` and `facts`.
* A delete or removal that cannot be undone asks first. A plain question (a
  heading, a sentence, two buttons) is `ConfirmDialog`
  (`components/ui/confirm-dialog.tsx`); one that carries more, such as a list or
  a field, composes `AlertDialog` itself.
* Empty states have exactly three shapes, by surface. A full pane or
  page-level empty/error is stock `EmptyState` with `Media variant="icon"`
  (inside a `Card` when it stands in for a card the data would have filled —
  `UsageEmptyCard`, the token grid). An empty *list* keeps its section header
  and shows one quiet `ItemCard` row with a description ("No reminders
  yet.") — unless that header already says the same thing, in which case the
  section is its header alone and no list box is drawn at all (Members →
  Invitations, whose header carries both the count and the way to add one). A
  transient surface (popover, drawer, menu) uses one muted inline
  line. Never hand-roll an icon box or a centered paragraph stack — two
  drifted copies of `EmptyState` have already been paid for and deleted.
* Spacing has one owner per axis. HeroUI modules — `Widget`, `ItemCardGroup`,
  `Card`, `KPI` — already carry their own header and content padding, so drop
  them straight into the column instead of wrapping them in padded `<section>`
  elements. Adding padding to both a parent and its child is what drove page
  rhythm to 15px on one destination and 40px on another.
* `SectionBar`'s horizontal padding matches `PageColumn`'s so a band title and
  the content beneath it share one left edge. Change them together.
* Chat is deliberately exempt from `PageColumn`: it is a full-height surface
  with its own scroll and composer geometry, not a document column.
* Chat side panes portal into the shell-level side-pane slot so their header
  sits beside the chat topbar and their body spans the full app content height.
  Pane state and content remain owned by the active chat. Every pane kind uses
  `ChatSidePaneShell` for width and motion; panes with local drafts stay mounted,
  inert, and accessibility-hidden while another pane temporarily owns the slot.
  Keep the pane shell's identity stable when its selected target changes; key
  target-specific content below the shell instead.
* Shell chrome, traffic-light clearance, topbar height, and panel seams belong
  to the shell components, not feature pages.
* Global command definitions live under `src/commands`; the shell only renders
  their groups.
  Cmd+K includes Light, Dark, and System mode commands and one command per color theme
  (`lib/color-theme.ts`), using the same device-local preferences as Settings. The mode
  commands are hidden while the color theme pins the mode. While a theme with a snowy
  roofline is on, it also offers one command per roofline snow (`lib/roofline-snow.ts`).

## Hooks

* Wrap tRPC React Query calls in capability hooks.
* Keep hooks narrow and data-first.
* Promote reusable hooks to `src/hooks/<capability>` once ownership is clear.
* Colocate feature-only hooks with the feature.
* Keep durable server state in React Query. Use scoped context or a tiny feature
  store only for volatile UI state that has not become durable server data.
* For chat and other streaming surfaces, patch exact volatile state from live
  events. Do not refetch durable list or log queries for every progress token.
* Effects are for external synchronization, not derived state.
* Chat hooks keep messages, lists, reads, and search in React Query. Realtime
  events are live notifications that invalidate or tail-read; recovery is
  refetching reads, never replaying events. Composition events stay
  component-local and are discarded on unmount.
  Selected attachment `File` objects stay composer-local; durable messages
  retain only attachment metadata, and authenticated byte transfer stays in
  focused attachment hooks.
* Attachment hooks reserve metadata over tRPC and transfer bytes directly
  against the app origin with a fresh AppSession access token. Do not convert
  attachment bytes into message-query data.

## Queries

* Name APIs as `<namespace>.<verb>` unless a narrower exception is clearer.
* Make `*.list` the normal lightweight list read for a namespace.
* Use focused `*.get` reads for detail screens.
* Invalidate list reads for membership or ordering changes.
* Invalidate detail reads for single-record changes.

### Query Policy

Server events own cache invalidation; `staleTime` is only the fallback floor.
The contract is executable in
`apps/website/src/lib/query-policy-contract.test.ts` and
`query-polling-contract.test.ts` — do not widen their allowlists to make them
pass.

* An idle App sends only justified polls. `refetchInterval`, `setInterval`, a
  timer beside a fetch, focus or reconnect refetch, keyless
  `invalidateQueries()`/`utils.invalidate()`, and `refetchQueries` outside
  reconnect recovery each appear only in an allowlist entry that names its
  reason. App e2e `idle-silence.spec.ts` checks the same promise on the wire
  over ten fake-clock minutes, through an AppSession refresh, hide/show, and
  offline/online.

* Every `useQuery` declares a named `queryPolicy` preset from
  `lib/query-policy.ts` (or an explicit `staleTime` with a stated reason).
  Both tRPC clients share a 30s default `staleTime` floor so an unpoliced
  one-off query cannot refetch on every mount.
* Events are live notifications; React Query owns recovery. No changing Server
  read opts out of staleness: `syncedSnapshot` (30 s) is the floor for
  event-covered reads, and the `chat.message` entity family is the one
  allowlisted `staleTime: Infinity` exception, kept fresh by targeted
  invalidation and its lists' bulk refetch. A read recovers on every start of
  the stream that owns it (first start, resubscribe after a socket reconnect,
  restart after a failure; only reads that may have missed a change refetch,
  `lib/start-reconciliation.ts`), a window focus past the 3-minute stale
  window (`refetchesOnFocus` plus `lib/query-focus.ts`, which also feeds the
  desktop window's native focus into `focusManager`), and staleness on mount.
  `volatileState` reads keep their own rules. Never replay or cursor events in
  the client.
* Realtime conventions ([Realtime](../api/realtime.md)): one focused
  subscription per event type, each with one hook under `hooks/realtime/` that
  owns its subscription and its exact cache response; no union stream,
  registry, or `switch`. Each hook wires `useSubscriptionRestart`, which
  restarts on error and on normal completion with backoff, recovers only the
  stream's owned reads after a failure, and answers refusal classes
  (`membership_lost` runs the Server-loss path in `hooks/servers/server-loss.ts`,
  `role_required` stops the stream, `UNAUTHORIZED` refreshes the session).
  Invalidate through the coalescer (`useTargetedReadCoalescer`) so a burst
  refetches each key once per frame with `refetchType: 'active'`; prefer
  invalidation, and for transcripts use its tail reads and per-entity
  invalidation. Root streams mount in `ServerRealtimeListeners` (one tiny
  component per hook) and `ServerEventListeners` (every accessible Server).
* Stream hooks are the single invalidation owner for their namespace.
  Mutations do not re-invalidate what an event already covers; at most they
  keep one narrow un-awaited invalidate as an ack fallback.
* A hook invalidates only the queries whose rendered payload its event changes.
  Ground it in what the read procedure actually returns, not in what sounds
  related. When an event names the record it changed, invalidate that record
  exactly and keep the broad invalidation for the null-id notice.
* Open a new stream per event type, not a shared bucket; a listener that also
  announces something (message notifications) takes the stream hook's
  `onEvent` callback instead of a second subscription.
* Never set `refetchOnMount: false` on a query that unmounts with navigation.
  Invalidation marks inactive queries stale without refetching them, so the
  stale-gated mount refetch (the React Query default) is what delivers those
  changes on remount.
* Never put a tRPC utils proxy path (`utils.chat.x`) in a dependency array —
  each property access is a fresh object. Depend on the stable `utils` root
  and the memoized input value instead.
* Show user-authored sends as app-local pending rows immediately; do not block
  the composer on server acks or awaited invalidation fan-outs.

### Instant Writes

A toggle, pick, rename, move or remove shows its new state in the frame it was
pressed. `useInstantWrite` in `lib/instant-write.ts` is the one way to do that;
no hook writes its own `onMutate` or `setQueryData` rollback.

* A write names its `record`, its `field`, the `send`, and what each cached read
  `shows` while it is out. `shown(read, input, change)` types that change
  against the read; `shownPages` does the same for an infinite read. Several
  hooks over one record share a small `<record>Shown` helper, such as
  `hooks/tasks/task-cache.ts`.
* Pending changes are layers over the Server's own answer. A read that lands
  while a write is out keeps the pending change on top, a failure drops only
  its own layer, and a settled write refetches only the reads it altered.
* Writes to one `record` go out one at a time, so versions stay in order. A
  second write to the same `field` replaces a waiting one, and only the latest
  one reports a failure. Give a write that must never be replaced its own
  `field`.
* A control stays enabled while its write is out. `isDisabled` or `isPending` on
  a switch or picker drops the second press.
* A failure uses the message the surface already shows: `'inline'` returns
  `error`, a function gets it for a toast. A row that leaves the screen cannot
  show an inline error, so the hook lives in a parent that stays or uses a
  toast.
* One-shot actions keep `useMutation` and a pending button: connecting, signing
  in, starting, stopping, creating a record whose id the Server mints, and
  anything a Computer has to do.

## Components

* Keep files small and focused.
* Pass small domain props or local view models, not whole query objects.
* Split large views by responsibility before adding more branching.
* Share reusable rows, badges, grouping helpers, formatting, and view helpers;
  avoid wrapper-only component chains.
* Prefer nested compositional pieces with clear ownership. Routes pass stable
  identity into a feature page. Data-aware leaves call the focused query or
  mutation hooks they need; React Query shares cached reads across those leaves.
  Keep state at a feature root only when multiple sibling regions must coordinate
  it, such as Chat view selection, the selected inline reply, or one shared realtime
  lifecycle stream.
* Do not fetch a feature's full data graph in a route, place it in context, or
  forward it through controller props. Context is for a stable cross-cutting
  capability, not a substitute for leaf-owned hooks.
* Compose HeroUI compound parts directly. Chat composers use Pro
  `PromptInput.Shell`, `PromptInput.Content`, and `PromptInput.Toolbar`; do not
  recreate a monolithic app-level PromptInput primitive.
* Haus Modals and AlertDialogs set `isDismissable` on their Backdrop so
  clicking outside the dialog acts like Cancel.
* A state-driven overlay starts at `Modal.Backdrop` / `Drawer.Backdrop` and
  carries `isOpen`, `onOpenChange`, and the dismissal props there — HeroUI's
  documented Controlled State shape. The `Modal` / `Drawer` root exists only to
  host a `Trigger`; keeping it around a trigger-less dialog mounts an empty
  React Aria press responder and logs "A PressResponder was rendered without a
  pressable child" for every such dialog on screen.
* A cluster of neighbouring icon triggers shares one tooltip: wrap it in
  `TooltipGroup` (`components/ui/tooltip-group.tsx`) and label each stock HeroUI
  `Tooltip` with `TooltipGroupContent`. React Aria keeps each trigger's delay,
  Escape, and `aria-describedby`; the group only renders the open label in one
  surface that glides between neighbours. See `.design/guidelines.md` (Tooltips).
* Composer `@`/`$` autocomplete and transcript reference rendering belong to
  the mentions capability. See [Rich References](../features/rich-references.md).

### Render stability on synced surfaces

A websocket-driven refetch replaces a whole query result, but a transcript
typically changed one row. React Query's structural sharing hands back the same
record objects for everything the server returned unchanged, so **source-object
identity is the change signal** — hosted chat messages carry no version or
`updatedAt` field to compare. Five kept chat views stay subscribed while hidden,
so a read that churns re-renders all of them; `features/servers/chat/transcript-render-isolation.test.tsx`
pins that one message renders one row, and App e2e `render-budget.spec.ts`
holds whole-App renders per interaction to the ratchet in
`apps/website/e2e/render-budgets.json`.

* Transcripts are normalized ([Realtime Events](../../specs/realtime-events.md),
  "Normalized transcript cache"): a transcript list holds message ids and
  immutable layout facts, and each message is its own `chat.message` entity
  that rows read through `useEntityTranscriptEntry` / `useChatMessage`. The
  root builds a row skeleton from layout facts
  (`features/servers/chat/chat-message-projection.ts`), so a reaction, task,
  or Task preview change re-renders only the row whose
  entity changed. Hidden kept views read entities with `subscribed: false`.
  `lib/targeted-read-coalescer.ts` owns tail reads, entity invalidation, and
  transcript recovery; nothing else patches lists or entities.
* View-model projections over synced lists reuse their previous output objects
  for unchanged source records, and return the previous array when nothing
  moved. Render rows compare structurally and keep their object, so memoized
  row slots skip.
* A reader of a high-churn shared query takes only what it renders through
  `select`: `useAgentAppearances` (Agents without availability, which flips every
  turn), `useChatAppearances`, `useListedChat`, `useChatListSelection` (the chat
  list reorders and moves unread counts on every message anywhere). A hook
  returns named result fields, never a spread query result: a spread touches
  every field, so React Query re-renders the reader on each fetch-status flip.
* A list surface renders its structure and lets each row select its own entry
  (`useChatNavigationLayout` and `useChatNavigationEntry` in the sidebar), with
  only the fields the row draws. Live per-record state (an Agent's presence)
  is read in the smallest leaf that shows it (`LiveAgentAvatar`). Sidebar rows
  navigate through `useSidebarNavigate`, not router hooks, which re-render on
  every location change. `features/shell/sidebar-render-isolation.test.tsx`
  pins this. On the web, that navigate and the shell's HeroUI link router
  (`useStableNavigate`) never push the route the window router shows or is
  loading (`useRouteHistoryMode`, read from live router state), so Back never
  lands on a duplicate entry; desktop tabs make the same push a no-op in the tab
  model (`navigateTab`).
* A context that carries both a high-churn value and a stable function splits
  them (`AgentActivityProvider`'s snapshot and its listener subscription).
* A render context that reaches rows through React context must hold its
  identity across those refetches, or every row re-renders regardless of how
  stable its props are. Keep event-time lookups behind a latest-value ref, keep
  derived maps content-stable, and give the context stable callbacks from the
  owning feature root.
* Expensive leaf rendering (markdown parsing) memoizes on value, not identity,
  because callers re-derive props such as mentions from the message text on
  every render.

## Styling

* `styles/global.css` owns import order and document defaults only.
* `styles/default-theme.css` and `.design/guidelines.md` started as exports from the
  saved HeroUI Pro design system and are now owned in code — the saved system is
  stale. Edit both directly and keep them consistent. `default-theme.css` holds
  the tokens in `:root` and one `@layer components` block of BEM overrides;
  reach for a token first, a BEM override when no token can express it, and a
  call-site class only for a genuine one-off.
* Page, dialog, section, and body text use the four type roles in `.design/guidelines.md`
  ("Document type roles"). Every step is carried by a stock component or by
  `SettingsPageHeader` and `RecordHeader`; a call site setting its own `text-*` size on a
  HeroUI part is the bug that role table exists to prevent.
* `styles/product-tokens.css` owns only cross-feature product concepts HeroUI
  cannot provide, currently sender differentiation and task-label colors.
* `styles/artifact-tokens.css` is the stable boundary for durable
  agent-authored HTML: a taught vocabulary of 40 role names, and nothing else.
  It is the only contract — renaming or removing a name is a breaking change,
  and a stored visual that references a removed name must be reauthored.
  Product components must not use it. Some published names read a different
  host role in the frame snapshot (`agent-html/tokens.ts`) rather than in that
  file — `--accent-foreground`, `--success-foreground` and
  `--warning-foreground` take HeroUI's `-soft-foreground` values, and
  `--radius` reads the artifact-owned `--radius-control`, so publishing a
  corner cannot reshape Tailwind's own scale. `--chart-1..5` is
  the one deliberate crossover: it is declared globally so `features/stats` and
  agent-authored visuals draw the same categorical palette.
* Feature behavior CSS stays beside its owner, such as chat motion and the
  Electron shell. It must not restyle HeroUI component appearance.
* At HeroUI `Avatar`, `Badge`, and `Chip` call sites, limit classes to layout,
  truncation, and named product semantics. HeroUI owns radius, spacing,
  typography, borders, hover, focus, and motion; do not recreate those styles.
* Use HeroUI semantic utilities directly. Add a custom token only when the
  value represents a durable product concept rather than a component,
  feature implementation, or alternate name for an existing HeroUI role.

## Forms

* For TanStack React Form, treat fetched records as mount-time snapshots.
* Prefer record-load gates, explicit snapshot keys, and field-level bindings in
  leaf components.
