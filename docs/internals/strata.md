---
summary: Strata is the architecture contract for Haus Nova, the native Mac client. It defines feature ownership, components, input, parity, lint and independent review.
read_when:
  - changing Haus Nova, Haus Kit, the native gallery or the Electron versus Nova parity driver
  - reviewing a native sprint or deciding where a Mac feature, state change, lint rule or test belongs
---

# Strata

**Haus Nova** is the native Mac client. **Strata** defines its architecture. **Haus Kit** owns
shared Odin components, AppKit controls and Metal rendering. [Run Nova](../../apps/nova/README.md)
or open the [sprint plan](../../apps/nova/PLAN.md).
Change this document in the same diff as a new boundary. Keep local instructions as pointers.

## Start with an observable outcome

Pick one journey from the [parity inventory](../../apps/nova/parity/inventory.json). Run it in
Electron. Identify the visible result, the durable effect and the existing API that owns it.
Use the same Server contract in Nova. Agree on what would disprove the change before coding.
Server contracts and accepted Haus product decisions govern any conflict with the reference app.

## Dependency direction

| Owner | Writes | Can use |
| --- | --- | --- |
| Haus Server | Durable collaboration state | Existing Haus API |
| Swift client | Tab histories, successful reads, drafts and pending writes scoped by Server and viewer | Shared Apple models, transport and app model |
| Mac host | Window, web views, input, native editing, accessibility and app lifecycle | Client, shell bridge, Haus Kit |
| Odin shell | Navigation controls, rail position and composition of features | Feature entry points, kit |
| Odin feature | Its view and local presentation decisions | Value inputs, kit |
| Haus Kit | Component geometry, hit targets, native controls, drawing commands and GPU resources | AppKit, TextKit, Metal |

Dependencies point down from the Mac host into the shell and from shell to features to kit.
The client has no rendering dependency. Features never import sibling internals. A shell
composition change is the only reason to change a shell file for a new destination.
The gallery and Nova are separate clients of the kit. Neither can import the other.

### Feature and component shape

- Start in `apps/nova/features/<noun>/`. Export a small draw procedure taking the current
  projection and available bounds. Keep logic near the feature. Add another file when it
  has a separate responsibility. No mandatory empty layers.
- A component takes values, emits draw commands and declares actions using the geometry it
  just drew. Derive hit testing, keyboard actions and automation from the same control.
  Use a native control for an OS editing or accessibility behavior that already exists.
- A feature owns specific layout. Promote a control to `packages/haus-kit/ui` when more than
  one real surface needs it, or when it is already a platform primitive. Shared controls get
  an isolated gallery story with named states. Use semantic ink, type and spacing from the kit.
- Treat the bridge as a synchronous borrow. Keep identity strings, user text and sessions in
  Swift. Use frame-local indices only for rendering. Resolve a target to a durable ID before
  asynchronous work. Frame rendering takes time as an input and never initiates I/O.
- Invalidation follows change. Suspend continuous drawing on static, hidden and paused views.
  One component never starts a timer or subscribes to a Server stream on its own.

### Native controls and the gallery

Start with the [existing Haus theme](../../apps/website/src/styles/default-theme.css) and the
corresponding Haus interaction. The [source catalog](native-gallery.md#find-a-component) links
installed HeroUI families to their Haus callers, examples, checks and known gaps. [Generate Kit tokens](../../scripts/agent-html-tokens/generate-haus-kit.ts)
when colors, typography, control geometry or the reaction catalog change. Check the result with
`bun scripts/agent-html-tokens/generate-haus-kit.ts --check`. The generated values travel with
the app so a Mac build can run offline.

- [Haus Kit](../../packages/haus-kit/ui) owns the visuals and targets for prompts, tabs, splits
  and other primitives. Emit a role, accessible label, enabled state and selection with each
  target. A disabled control stays readable and cannot be invoked. Place contextual items after
  their owner. Use AppKit for text selection, editing, system menus and date input. A control
  Haus keeps beside its trigger, such as a reaction grid or color picker, stays in the window.
  Let Kit own its surface and hit targets. Reuse native editing and accessibility inside it.
- Start with the [Haus radius tiers](../../.design/guidelines.md#radius-tiers). Radius and
  curve are separate. Use `.Squircle` for normal buttons, including ghost and icon buttons.
  Opt into `.Round` for the shapes Haus marks as circles or capsules. These include message
  bubbles, the compact composer, its Attach and Send controls, sidebar Search and New, and
  Jump to latest. The expanded composer and Cancel reply keep the default curve. Carry the
  same geometry through paint, hover, press, clipping and keyboard focus.
- Odin emits the destination layout. [ComposerMotion](../../packages/haus-kit/Sources/HausKit/composer-motion.swift)
  projects a single frame for Metal, the editor, pointer input and accessibility. Interrupt a
  transition from the frame on screen. Reduced motion goes straight to the destination.
- The host installs the editor inside the Kit field. `DisplayScene.hit` makes the padding focus
  the editor while preserving adjacent actions. For animated disclosures use `Renderer.hit` so
  clicks follow the visible rows. Leave marked text alone during a redraw.
  Use the same action from a shortcut, a contextual menu and an accessibility request.
  Keep focus on a stable identity across a reorder. Scope traversal to an open modal, then
  return to the invoking control. Stop hit testing a closing overlay as soon as dismissal
  begins, including native fields inside an animated surface.
- [Gallery stories](native-gallery.md) are local examples. A reusable component takes typed
  values from each client. Keep the fixture, inspector and gallery actions out of Nova.
  Exercise a shared change in the gallery and the affected Nova journeys. Gallery captures
  alone earn no credit in the parity inventory.

### Shared control identity and search

Use [KitControlID](../../packages/haus-kit/Sources/HausKit/control-id.swift) for targets. The
renderer and AppKit consume its serialized value. Use an action, role and stable choice key.
Give two controls invoking the same action distinct keys with Odin’s `key=` argument. A slider’s
position and a disclosure’s next value change, so keep those out of its key. In Nova, resolve
tabs, browser pages, sidebar rows and recovery drafts to entity IDs before reusing buttons.
In Gallery, route by `scene.story`. The build derives StoryID and the Odin registry from the same
folder list. Display names remain available to users and the interaction driver.

[KitCommandSearch](../../packages/haus-kit/Sources/HausKit/command-search.swift) owns command
matching, navigation, Return, Escape and accessibility links. Nova supplies live destinations
and AppKit table rows. Gallery supplies an embedded Odin card. [KitSearchList](../../packages/haus-kit/Sources/HausKit/search-list.swift)
owns searchable menus. Use its `models` constructor for Home. The client supplies choices,
an anchor and the action to take with the chosen ID. Rebuild accessibility rows before placing
a filtered list. Escape clears text before dismissal. Return focus to the trigger on selection.
Run `shell.commands` and `shell.home` plus Gallery’s input, pickers and menus checks.

### Choosing a Mac control

Give each target one input owner and one accessibility element. Prefer a standard AppKit
control when its behavior fits. Keep the native view alive across redraws and project the
Kit frame, enabled state and value onto it. Remove the overlapping button, synthetic
accessibility element and canvas event handler. A host binds the control to its existing
writer and decides where focus goes after a commit. Keep product choices out of Kit.

| Interaction | Reference | Boundary |
| --- | --- | --- |
| Single choice | [Project and Machine](../../packages/haus-kit/Sources/HausKit/picker.swift) | Haus paints the closed trigger. A transparent NSPopUpButton tracks the system menu. Key selection by ID. Expose its popup cell once. Keep searchable, multi-control popovers on the Haus surface. |
| Binary | [KitToggle](../../packages/haus-kit/Sources/HausKit/toggle.swift) | An `NSButton` with switch semantics takes Haus visuals. Select typed `.Switch` and `.Checkbox` roles directly, never by decoration. Return and Space reach the same action. Formatting icon toggles are explicitly `.Switch` and use KitToggle. `ui.choice` composites, radio and chips stay on their existing paths. |
| Editing | [Composer](../../packages/haus-kit/Sources/HausKit/composer-editor.swift) | Keep the NSTextView, its selection and undo stack. Never rewrite marked text or submit it. Return, Send and accessibility use one submission path. |
| Custom layout | [Pane divider](../../packages/haus-kit/Sources/HausKit/pane-splitter.swift) | Odin owns both pane frames and emits the divider range. A single NSControl takes drag, arrow keys and accessibility writes through the same clamp. Use NSSplitView when AppKit owns both panes. |

Only add a custom adapter for a specific interaction the stock control cannot represent.
Name the missing behavior in review. Check pointer-to-keyboard transitions on the same
responder, cancellation and focus restoration, removal, disabled state and semantic identity
after a reorder. A modal owns traversal and hides the covered actions. Test the view a user
actually hits and the element a Mac accessibility client sees, which can be its cell.

### Reviewing an interaction

1. Find the control in the running Haus app. Record its source, start state, trigger, visible
   response, dismissal and focus destination. A HeroUI component name alone omits the way
   Haus composes it. Include a frame during motion when timing matters.
2. Recreate that sequence in Gallery. Use the shared control and the same input path as a
   person, including hit testing through any native child view. Check the smallest layout,
   larger text, both themes, keyboard and accessibility actions. Try interrupting the action.
3. Run [the paired review](native-gallery.md#compare-with-haus) for the affected states.
   Inspect both originals. Add a missing reference to the same driver when a change needs it.
   Keep unpaired states marked as such. A successful capture starts visual review.
4. Give the reviewer both sides and the interaction to challenge. Record each material
   difference in the sprint plan with its reason and disposition. Match Haus by default.
   Get explicit product approval before treating a different interaction or design as accepted.
   Reopen review when the reference, component or input path changes.
5. Keep readback and PNG work in capture tools. For a rendering change compare
   [offscreen samples](../../apps/nova/parity/README.md#composer-motion-and-recovery)
   with the same fixture and scale. Check live pacing separately. Never infer VoiceOver
   speech from a role, or system menu tracking from a programmatic menu action.

### Navigation and attention
Each window’s client owns [tabs and history](../../apps/nova/Sources/NovaClient/tabs.swift).
Follow [navigation](../adr/0046-the-sidebar-goes-pages-open-to-the-right.md) and
[tab ownership](../adr/0039-desktop-tabs-are-equal-pages.md). The shell lays out tabs.
The [host](../../apps/nova/Sources/Nova/windows.swift) routes commands to the key window
and saves its layout on quit. Within a window, duplicate chats share a draft. Move by
tab UUID after checking both sessions and draft ownership. Restore only destinations
available to the current viewer on the same Server.

A loaded page alone says nothing about what someone saw. The host reports the newest
message inside the visible transcript while its window has focus. The shared Apple
`ChatReadLedger` tracks progress. Only the client writes `chat.markRead`. A hidden
chat can gain an unread badge through a channel list refresh without opening its page.

The [sidebar](../../apps/nova/Sources/NovaClient/sidebar.swift) joins active chat IDs to
the Captain directory. Reuse the Apple [Captain folder model](../../apps/ios-swift/Sources/HausAppModel/CaptainOrganizationModel.swift)
for synced membership. Refresh folders on foreground and reconnect. Keep row order and folds
on this device per Server and viewer. A keyboard move is a preview until drop. The Mac host
retains each button and its focus by chat ID across a reorder.
The [Odin feature](../../apps/nova/features/sidebar/sidebar.odin) places the visible rows.

The [rail](../../apps/nova/shell/rail.odin) and the [command menu](../../apps/nova/Sources/Nova/commands.swift)
open the same typed destinations as keyboard shortcuts. Keep one tab history. Project
the current section to one selected rail item for drawing and accessibility. While the
menu is open, typing belongs to search. A covered transcript cannot advance a read.
On dismissal, restore the editor that owned the insertion point.

[Section reads](../../apps/nova/Sources/NovaClient/sections.swift) use the active Server
scope. Cancel on navigation and reject late results. Find tasks reads `task.list` and
the sidebar reads `task.listActive`. The same Task events refresh both when visible.

### Home and Task starts

The [Home feature](../../apps/nova/features/home/home.odin) owns picker and prompt geometry.
AppKit owns multiline editing and menus. [Home](../../apps/nova/Sources/NovaClient/home.swift)
holds one draft per window and uses the shared Apple `AskAnythingPlan` to assemble the
Server input. Publish choices together, including the Project’s Machine preference.
Reuse the request ID after a lost reply only when the entire normalized input still matches.

The client calls `task.start`. An unchanged source tab opens the returned Task beside Home.
Keep the tab’s identity distinct from its position. Switching or closing the source tab
while awaiting the response must leave the newly selected page alone. The Task ID names
the destination. Its Server-issued chat ID names the transcript. `task.onCreated` and
`task.onUpdated` refresh `task.listActive`. A Task shares the same chat reader and
message events as a Project.

### Native web pages

The [Mac host](../../apps/nova/Sources/Nova/browser.swift) owns each live WebKit view,
its website history and the selected browser page. The host turns explicit web
links in native text into page opens. The sidebar navigates the conversation pane on either side.
Odin owns [the two rows](../../apps/nova/shell/tabs.odin), the divider limits and
[page bounds](../../apps/nova/features/browser/browser.odin). A redraw or a change
of channel repositions the existing view. Only a navigation loads a page.

Use a dedicated [WebKit data store](https://developer.apple.com/documentation/webkit/wkwebsitedatastore)
for websites and a temporary one for comparisons. Keep Haus credentials, native message
handlers and Computer access out of the page. Restrict navigation to HTTP(S). Check
[desktop browser ownership](../features/browser-tabs.md#desktop-ownership) before
expanding this boundary. Review new permissions and downloads separately.

### Events and recovery

A user action has one handler and one writer for each value. The shell handles presentation.
The Swift client owns effects. Events from the Server follow [focused realtime events](../../specs/realtime-events.md).
Refresh authoritative reads on reconnect. Discard late reads for an abandoned selection.
Keep pending rows separate from durable history. Reuse a send nonce across a retry and retain
the draft on failure. A Computer outage must not hide synced content. Clients never invent
execution routing or contact a Computer to send a message.

Follow [Send](../../apps/nova/features/chat/chat.odin) through the
[Mac controls](../../apps/nova/Sources/Nova/surface.swift) to
[chat drafts](../../apps/nova/Sources/NovaClient/chat-drafts.swift). The Swift client owns
one active write per chat and keeps a newer draft separate. A receipt frees the editor for
another send. The message-created event triggers a fresh read. Either can arrive first.
A matching Server row confirms the send by Server, chat, viewer and nonce, even when
the reader is browsing older messages. Retain the local row and staged files across
navigation until the transcript window includes the message or has passed its sequence.
Key recovery actions by draft ID.

The [transcript](../../apps/nova/Sources/Nova/transcript-entry.swift) can display a local send
and its staged thumbnails beside Server rows. Only posted rows own message IDs, offer message
actions and advance read cursors. When the confirmed row arrives, transfer the image cache
to the Server attachment IDs. Scope media to its originating message so stepping through an
open viewer survives a new page of chat history.

[KitMessageHost](../../packages/haus-kit/Sources/HausKit/message-host.swift) connects Nova and
Gallery’s Live conversation to the same selectable text, actions, quotes and reaction piles.
The host resolves the current message by ID in document coordinates. Kit owns the menu,
focus and input. Nova dispatches to the chat client. Live changes only its local rows.

Keep the same visible message and selection when paging in either direction. Only the
authoritative end of history follows incoming messages. Pause that follow while a menu
owns focus. An explicit jump or send can return the reader to the latest messages.
Keep typing activity scoped to the selected chat and separate from transcript rows.

## Checks, lint and review

Run `bun run lint:strata` for a quick check of the native boundaries, including untracked
sources. Both `bun run lint` and `bun run lint:fix` run it. The [Haus plugin](../../scripts/lint/haus-rules/plugin.mjs)
registers native rules separately because Oxlint parses JavaScript and TypeScript.
The [native runner](../../scripts/lint/check-strata.mjs) needs only Git and Bun.

- [Import rules](../../scripts/lint/haus-rules/strata-imports.mjs) enforce dependency direction
  at source imports. Use `kit:ui` in Odin features. Only the Nova shell imports `feature:*`.
  A relative path can compile locally and still cross the boundary. Keep AppKit out of
  NovaClient and Server transport out of controls.
- [Bridge rules](../../scripts/lint/haus-rules/strata-bridge.mjs) compare registered Odin
  `enum i32` and Swift `Int32` declarations by case name, order and numeric value.
  Register both sides of a new pair in `strataContracts`. Put deliberate name differences
  on that pair. Keep values implicit or use plain decimal literals.
- [Control rules](../../scripts/lint/haus-rules/strata-controls.mjs) check the shared Kit declarations,
  calls in both production clients, label use in identity and title-based story routing.
  These checks inspect tokens. The journeys prove actual event delivery.

Both native builds run [the layout check](../../scripts/check-native-layout.sh) before linking.
Clang checks Odin’s sizes, alignments, offsets and types against Swift’s imported C records.
Register new records in [the probe](../../scripts/check-native-layout.odin)
and map any flattened Workspace fields whose C names differ.

Add positive and negative examples beside each rule in `*.cases.mjs`. Run
`bun test scripts/lint/haus-rules/haus-rules.test.ts`. These checks cannot
validate memory layout, package resolution or runtime behavior. Keep the native checks below.

1. Keep a violation hard to express. Use typed actions and Swift package boundaries. Check
   each Odin feature with just its own package and kit collection before assembling the app.
   [`nova.sh check`](../../apps/nova/nova.sh) runs Odin with `-vet` and treats Swift and Odin
   warnings as errors. Prefer removing an obsolete path to maintaining a second version.
2. Run `bun run lint`. TypeScript conventions belong in the repo Oxlint plugin or
   `@zknicker/lint`, with valid and invalid cases per rule. Never assert source text or file
   shape in behavior tests. Use native compiler checks for Odin and Swift. No new CI jobs.
3. Pick the smallest proof for a named regression. A pure test is appropriate for a state
   transition that cannot be seen cheaply. A cross-client journey owns the integration.
   Avoid repeating it in each layer. Compare semantics and inspect images separately.
4. Before pushing, give a fresh, read-only reviewer the sprint goal, base revision, diff,
   this contract and proof commands. Ask them to falsify the result independently. They
   should trace one user action to the writer, try an adverse case, inspect the result, and
   name the largest removable piece. They must distinguish observed failures from speculation.
5. The lead resolves findings, reruns affected checks and records scope, evidence, review
   disposition and open risks in the sprint plan. A known false pass, broken boundary,
   data-loss bug or untested claim blocks parity credit. Review suggestions require a
   concrete benefit to the current journey. Split independent changes by intent.

## What counts as parity

A candidate in the inventory names an executable journey. Only a fresh successful run is
evidence for the exact behavior exercised. It must use the real Electron shell, real Nova
host and the same isolated fixture, with a unique run directory. Exercise controls through
each client's input path. Compare user-visible outcomes and, for writes, Server identity,
ordering and multiplicity after a fresh read. Retain both images, observations and a result.
Keep comparisons offscreen by default. An offscreen capture proves rendering and control
geometry. Focus, occlusion and native sheets require an explicit foreground run. Never
synthesize an active window or advance a read marker just to pass a comparison.
Missing clients, unavailable fixtures and stale or absent results never become a pass.
No automated sends into a personal, development or production workspace.
