---
summary: React ownership and conventions for routes, the shell, hooks, queries, realtime, components, render stability, styling, and forms, with the reasons behind each.
read_when:
  - changing React file layout, shared UI ownership, frontend hooks, or presentation helpers
  - changing route structure, loading behavior, the shell, desktop tabs, or component boundaries
  - reviewing React data ownership, query policy, realtime hooks, or render stability
---

# React

Before changing React structure, behavior, data flow, or state, use the
`architect-react-features` skill. Use `vercel-composition-patterns` when a component API, provider,
context, or shared UI changes. Reapply both audits to the finished diff, then pick the proof from
[Change Routing](../operations/testing.md#change-routing).

Composition guidance never overrides data ownership: durable Server state stays in React Query,
data-aware leaves call focused hooks, and context never distributes a fetched data graph. Lift
state or add a provider only when sibling regions share UI behavior or one external lifecycle.

## Ownership

| Area | Owns |
| --- | --- |
| `routes/` | Thin route entrypoints and route-level boundaries |
| `features/` | Page and workflow composition plus feature-local state |
| `commands/` | Global command definitions grouped by capability |
| `components/` | Reusable presentation owned by a product capability |
| `hooks/<capability>/` | Reusable data, mutation, and event hooks |
| `lib/` | Non-React formatting, view models, and boundary adapters |

Presentation contracts belong to the App capability that renders them. Server adapters project
`@haus/api` results into those contracts at the feature boundary.

## Routes

- An unresolved query is not an empty collection. Keep the destination shell mounted, reserve a
  neutral region until the first read settles, and show an empty state only after a successful
  empty result. No skeletons or loading decoration for ordinary fast reads.
- Keep cached data visible through background refreshes. Durable synced reads use the
  synced-snapshot policy, so back-and-forth navigation reuses the last snapshot.
- Keep the authenticated Server shell mounted across session refresh and socket reconnects.
  Transport credentials and connection generations are never React keys. Only a real identity
  change replaces the authenticated surface, keyed by the Haus user id.
- Destination frames load with the Server shell (`server-route-shells.tsx`) and render
  synchronously, so chrome never waits on an import. Section content is code-split behind local
  Suspense boundaries and warmed on idle and on hover. A preload never creates a Chat.
- `ActivationFrame` sits above `RouterProvider` so the activation ghost's animation survives
  sign-in and loading. Do not key it, add another ghost, or hide it with `display: none`, which
  resets its clock.

## Shell

- **One shell, slot-filled pages.** `ServerLayout` owns the scaffold, the rail, and one persistent
  sidebar that every destination keeps mounted. Left-sidebar changes are navigation, so they are
  instant. Shell chrome, traffic-light clearance, topbar height, and panel seams belong to shell
  components, never to feature pages.
- **One page band per page.** Every content surface fills its topbar with `PageBand`
  (`features/shell/page-band.tsx`) slots, so trail, view tabs, and controls sit in one place on
  every page. A chat is the exception: it has no band on desktop and only its identity row on the
  web.
- **Back and Forward belong to the shell**, never a page (`features/shell/history-buttons.tsx`).
- **Desktop tabs route per tab** ([ADR 0039](../adr/0039-desktop-tabs-are-equal-pages.md)). The
  window router keeps only the Server shell. Each tab renders the shared page table under its own
  `IsolatedTabRouter` (`features/shell/tab-router.tsx`), so every router hook in a page acts on its
  own tab with no call-site changes. Frames render in one layer keyed by tab id and are never
  reparented; panes are geometry only. Hidden tabs render in `<Activity mode="hidden">`, so a
  component whose effect builds DOM from props must rebuild from the latest props.
- **Navigation verbs** follow [ADR 0046](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md):
  inside a page, a push to another page opens to the right; window chrome navigates the left
  pane's tab in place. Capture a modified click's intent at click time and pass it explicitly, so
  it survives an `await`.
- **Pages read tab presence, not the window.** `useTabPresence()` gates mark-read and key
  handlers. A page that can be a tab renders host-agnostically and works at 420px.
- **Kept chat views.** The chat route keeps its five most recent views mounted and effect-alive
  (`kept-chat-views.tsx`), so a revisit is a CSS reveal instead of re-running every effect. Because
  their effects keep running, anything that used to ride a remount gates on presence instead.
  `kept-chat-view-invariants.test.tsx` covers each gate.
- **Transcript render window.** A transcript renders a window of rows, so a chat switch costs the
  rows on screen. Out-of-window rows stay in flow as placeholders without a `messageId`, so read
  tracking, scroll restore, and native anchoring never see them. TanStack Virtual's absolute
  positioning is deliberately not used: the scroller's prepend detection, restore, visibility
  tracking, and anchoring all need in-flow children, and the last virtualizer took about 900 lines
  of scroll control to replace them.
- **One page measure.** Routed destinations render inside `PageColumn`, one `max-w-6xl` measure
  for every page, because per-page widths made sibling pages jump width one click apart. Settings
  has its own single measure (`SettingsPageColumn`). Chat is exempt: it is a full-height surface,
  not a document.
- **File a setting by who it affects**: the reader, the shared Server, or a Computer. A setting
  about you goes in Preferences even though Settings mounts under `/s/:slug`.
- **One command opens a Captain.** Every surface calls `useOpenCaptain`
  (`hooks/agents/use-open-captain.ts`), which opens the Captain panel and pushes the Captain's chat.
- **Compose stock HeroUI Pro parts.** A section is `ItemCardGroup`, a row is `ItemCard`, a table is
  `DataGrid`. The Computer overview (`features/computers/`) is the worked reference. A dialog body
  uses the same row parts, not a stack of form fields. Controls sit at the altitude they act on:
  the page band for the page, the group header for a section, the row's action for a row.
- **Empty states have three shapes**: stock `EmptyState` for a pane or page, one quiet `ItemCard`
  row for an empty list, and one muted line in a transient surface.
- **Spacing has one owner per axis.** HeroUI modules carry their own padding, so drop them straight
  into the column. Padding a parent and its child is how page rhythm drifted from 15px to 40px.

## Hooks

- Wrap tRPC React Query calls in narrow, data-first capability hooks. Colocate feature-only hooks.
- Keep durable Server state in React Query. Use scoped context or a tiny store only for volatile
  UI state.
- Effects synchronize external systems. They never compute derived state.
- Composition events stay component-local. Selected `File` objects stay in the composer, and
  attachment bytes never enter message-query data.

## Queries

Server events own cache invalidation. `staleTime` is only the fallback floor.

- Every `useQuery` declares a named `queryPolicy` preset from `lib/query-policy.ts`.
  `syncedSnapshot` (30 seconds) is the floor for event-covered reads. The `chat.message` entity
  family is the one `staleTime: Infinity` exception, kept fresh by targeted invalidation.
- An idle App sends only justified requests. Every poll, focus or reconnect refetch, and keyless
  invalidation needs an allowlist entry with its reason in
  `apps/website/src/lib/query-policy-contract.test.ts` or `query-polling-contract.test.ts`. App e2e
  `idle-silence.spec.ts` checks the same promise on the wire.
- A read recovers on every start of the stream that owns it, on focus past the stale window, and
  on mount when stale. Never replay or cursor events in the client.
- One subscription per event type, each with one hook under `hooks/realtime/` that owns its
  subscription and its exact cache response ([Realtime](../api/realtime.md)). Each wires
  `useSubscriptionRestart` and invalidates through `useTargetedReadCoalescer`.
- A stream hook is the single invalidation owner for its namespace. A mutation does not
  re-invalidate what an event covers.
- Invalidate only the reads whose returned payload the event changes, grounded in what the
  procedure returns. When the event names a record, invalidate that record exactly.
- Show a user's send as an App-local pending row at once. Never block the composer on acks.

## Components

- Pass small domain props or local view models, not whole query objects.
- Routes pass stable identity into a feature page, and data-aware leaves call the hooks they
  need. Keep state at a feature root only when sibling regions must coordinate it.
- Compose HeroUI compound parts directly. Two shapes mean a component is being replaced rather
  than composed: a layout element dropped into a compound header or footer, and a `className`
  that cancels the component's own padding or gap. Both typecheck and both caused real bugs, such
  as a `Form` around `Drawer` parts that unpinned the footer. `haus/heroui-compound-children`,
  `haus/heroui-dialog-form`, and `haus/heroui-spacing-override` catch them, but not a `className`
  built through `cn()` or a variable, so read the component's anatomy first.

## Render stability

A socket-driven refetch replaces a whole query result while usually one row changed. React Query's
structural sharing returns the same objects for unchanged records, so source-object identity is
the change signal. Five kept chat views stay subscribed while hidden, so a read that churns
re-renders all of them. `transcript-render-isolation.test.tsx` and App e2e `render-budget.spec.ts`
hold this.

- Transcripts are normalized: a list holds ids and layout facts, and each message is its own
  `chat.message` entity ([Realtime events](../../specs/realtime-events.md)). A reaction re-renders
  one row. `lib/targeted-read-coalescer.ts` alone patches lists and entities.
- Projections over synced lists reuse previous output objects for unchanged records.
- A reader of a high-churn shared query takes only what it renders through `select`.
- List surfaces render structure and let each row select its own entry. Live per-record state is
  read in the smallest leaf that shows it.
- A context that carries both a high-churn value and a stable function splits them. A render
  context keeps its identity across refetches.
- Expensive leaf rendering, such as markdown parsing, memoizes on value, not identity.

## Styling

`AGENTS.md` and `.design/guidelines.md` own the theme ladder. React-side rules:

- `styles/global.css` owns import order and document defaults only.
- `styles/product-tokens.css` holds only cross-feature product concepts HeroUI cannot express.
- `styles/artifact-tokens.css` is the contract for agent-authored HTML ([Agent-authored HTML](agent-html.md)),
  not for product components. `--chart-1..5` is the one deliberate crossover, shared with
  `features/stats`.
- Feature CSS may own layout and behavior next to its feature and never restyles HeroUI
  appearance.

## Forms

With TanStack React Form, treat fetched records as mount-time snapshots. Prefer record-load gates,
explicit snapshot keys, and field-level bindings in leaf components.
