# Haus Nova delivery plan

[Strata](../../docs/internals/strata.md) governs architecture and review. Integrate one
[journey](parity/inventory.json) at a time with separate file ownership and proof per task.

### Native skill routing · 2026-12-18 UTC

The [root instructions](../../AGENTS.md#haus-nova) route native work by owner and stage.
Fresh Claude Code and Codex sessions on an instructions-only snapshot selected the right
owner for a shared picker and a lost draft, verification for two comparisons and review
for a completed change. Neither loaded a native skill for an architecture question or
an Electron-only request. Codex also consulted verification while planning both fixes.
Review clarified where read-only comparisons stop. Both clients reported missing
evidence on that follow-up. These probes cover skill selection only.

### Strata foundations · 2026-12-18 UTC

Both clients use Kit command search and the Model list. Commands retain different
presentations. Home now puts effort in the Model popover. Run `shell.commands` and
`shell.home`. Review caught duplicate button keys and proof-only lint references.
Empty search exposed stale accessibility rows in both hosts. Replace them before layout.
The native builds reject swapped equal-width Workspace fields before launch.
A fresh Claude Code session found both search callers and changed one Kit file in an
isolated accent-matching trial. The same probe passed 8/12 before and 12/12 after.
The production matcher keeps its current behavior. The Gallery sweep covered 54 pages
and 209 variants. Physical clicks, speech and foreground focus remain unverified.

| Sprint | User outcome | Exit evidence |
| --- | --- | --- |
| 1 · First conversation | Open the Mac shell and exchange messages with Electron in #all | Isolated send, read, reload, screenshots and Server record comparison |
| 2 · Workspace | Navigate the real sidebar, commands, history, tabs, splits and windows | Reopen workspace and recover the correct destination, focus and draft. Spike browser compatibility early |
| 3 · Daily chat | Read and author rich conversations, replies and attachments | Long history, selection, input methods, reconnect, offline and retry journeys |
| 4 · Agent work | Manage Captains, Tasks, Decisions, Work, Search and notifications | Handoff and completion observed from both clients |
| 5 · Content | Use Drive, artifacts, web pages and file previews together | Browser isolation, navigation, persistence and content comparisons |
| 6 · Mac beta | Sign in, use settings, update and recover reliably | Account, accessibility, energy, launch, release and rollback proof before distribution |

## Sprint 1 handoff

`chat.all` passed in an isolated fixture on 2026-12-17 UTC. Both clients received one live
message and, after restarts, matched the Server’s IDs and order. Disabling the message-created
refresh broke live reads. Restoring it fixed them. Rerun [`./nova.sh compare chat.all`](parity/README.md).

## Sprint 2 · Workspace

Pending an explicitly requested foreground run for [`shell.tabs`](parity/README.md#tab-history-drafts-and-unread-messages).
The client keeps channel history per tab and drafts per chat. The Mac window supplies
focus and the visible message sequence. Odin draws the row and the unread badges.

- The first run showed the restored draft and the new message while macOS was locked.
  The badge correctly stayed unread. Require an active window in each client during
  the hidden interval and after reveal. Leave this pending until the person at the Mac opts in.
- An isolated client check supplied an inactive viewport, then two visible sequences.
  The Server-backed list went from nine unread to one to zero. Native controls also
  passed background open order, Back, close and reopen, safe middle-click, draft
  insertion point and visible row checks. These checks alone do not establish parity.
- Review reproduced reversed background tabs and a duplicate fallback on channel removal.
  Navigation now has one writer. Two [regression cases](Tests/NovaClientTests/tabs.swift)
  cover insertion order and removed channels. Middle-click cannot submit a draft.
  Capture Electron only once the outgoing badge leaves the screen.

An unlocked run exposed the last cached message at the bottom after returning to a
chat. TextKit had left its 18-point inset below the visible text. A 12-point tolerance
prevented following the next message. Using the actual inset fixed the isolated
reproduction. After the peer sent sequence 16, Nova now showed 16 instead of 15 and
preserved the draft and caret. Scrolling up still excluded the later rows. Review
also caught a check that ignored extra Home tabs. Count every tab and verify the active one.

### Browser feasibility

A local macOS probe on 2026-12-17 used a disposable named `WKWebsiteDataStore` and an
independent `URLSession` with synthetic cookies. Back and Forward restored each URL. A
second process retained the website cookie. Neither session saw the other’s cookie.
Both temporary profiles were removed. Use a dedicated WebKit store for the first
[web page](../../docs/features/browser-tabs.md#desktop-ownership) in a right pane.

### Split-pane handoff

[`shell.panes`](parity/README.md#live-page-beside-a-chat) passed on 2026-12-17 UTC. A peer
posted a local page in `#all`. The right web view loaded once per client and remained live
through `#product` and Back. The draft returned intact. Each client identified the same
Server message. Nova also resized and closed the right pane. The comparison uses AppKit’s
link action after hit-testing. Physical mouse input still needs a foreground check.

Review caught a title arriving after the first paint. Native chrome now follows WebKit
title, URL, load and history changes. Reopening the same URL selects the live page. The
driver checks all chats for accidental draft sends. Keep `browser.tabs` uncovered until
real website compatibility, permissions, downloads, overlays and keyboard focus are
tested. Server, Computer and execution routing stay unchanged.

### Sidebar handoff

[`shell.sidebar`](parity/README.md#sidebar-order-and-folders) passed on 2026-12-17 UTC.
Both clients swapped the first two Projects and Captains with the keyboard, filed
Blippy, restored the folder after reload or relaunch, then removed it. The Server
confirmed the viewer and exact Captain ID. Both clients showed the same order with
`#all` first after the removal. The two Captains can start in either order.

Review traced an incorrect destination when a keyboard preview was canceled. Input now
resolves the row before restoring the order. Focus follows the chat ID. The journey
also cancels with Escape and checks focus. Reading a stored order could hide a sorting
bug, so both clients reveal the loose Captains again through their folder menus.
A separate 500-point window check moved row 2 to row 16. Escape scrolled back
and restored focus. Arrow keys reached the offscreen rows, and Return during
a second move opened the intended chat.

This journey covers keyboard order and folder membership. Pointer drag, nested Tasks,
person DMs and the rest of the rail remain open. Both clients now stay on Home for
the sidebar comparison. The foreground comparison is separate.

### Home handoff

[`shell.home`](parity/README.md#start-a-task-on-home) passed on 2026-12-17 UTC. Both clients
chose planning, Studio Mac and GPT-5.6 Terra. Each opened the created Task beside Home.
PostgreSQL confirmed one first message per Task, the exact routing choices and medium
effort. No live model ran. Nova reads the actual Task chat and lists active Tasks.

Review caught a lost-reply risk. The Server returns an existing Task for the same
request ID even if the input changes. A [focused test](Tests/NovaClientTests/home.swift)
covers identical retries, changed prompts and changed Machines. The submission belongs
to a tab by identity so closing that tab cannot redirect the next one. A screenshot
exposed Home being replaced by the Task. Both drivers now check the two tabs. The Mac
host checks the reachability of each picker before invoking its menu action.

The native client keeps one Home draft per window. The comparison omits custom effort,
repo and branch selection, the Task details panel and physical menu interaction.
Command-T stays reserved for a future browser tab. Use Go → New Task.

### Comparison windows

Comparisons isolate Electron and Nova in hidden windows. On 2026-12-17 UTC an
independent observer recorded zero activations across 459 samples. Sidebar and tabs
require explicit foreground permission. Only the opt-in composer pacing comparison
shows a click-through window without taking focus.

### Command navigation

[`shell.commands`](parity/README.md#commands-with-the-sidebar-hidden) passed offscreen on
2026-12-17 UTC. Both apps opened Drive from search, visited five destinations and went
Back. The sidebar stayed hidden and the tab count stayed at one. The seven selected
icons matched, including Work on Find tasks. Both showed the single seeded file under
Haus, the named issue and Task, an empty Inbox and both Captains in Activity.

Review identified a way to move typing behind an open command menu. While search is
visible, tab shortcuts stay disabled. The driver checks that Escape restores the draft
and selected text. Search results clear on membership loss. The drawn selection and
accessible selection now share one rail ID, and Task events refresh Find tasks.

The sections show Server reads. They omit issue editing, Decision answers, browsing
folders and paging back through Activity. Keep those journeys separate.

### Gallery interactions · 2026-12-17 UTC

[Haus Gallery](../../experiments/haus-metal/README.md) opens on AI chat. Nova and Gallery
share controls, text editing, menu geometry, reactions, motion and Haus tokens through
[Haus Kit](../../packages/haus-kit/ui). Gallery stories use local fixtures. They earn no
connected workflow credit.

- Run `./gallery.sh dev --background` for a live preview. A successful build replaces
  the process. Clicking the new window restores the Dock icon. The preview restores the
  current example, appearance, size and location. Text drafts and active overlays reset.
  Launch-time activation was intermittent. Deferring the window until after launch and
  waiting for user activation before becoming a regular app stopped it in observed reloads.
- [The catalog](../../docs/internals/native-gallery.md#find-a-component) maps 102 product
  families to 84 interaction groups. The installed libraries exposed 1,429 runtime exports,
  including utilities and compound parts. The scan resolved 4,298 static uses. Each row
  names what its example covers and what is still missing in the product.
- `./gallery.sh verify` passed on 54 pages and 208 variants in both themes. The 1,334
  action count includes repeats. The minimum layout with larger text, 22 focused groups,
  `window-check`, 35 documented examples and rejection of a disabled action passed.
- [The paired review](../../docs/internals/native-gallery.md#compare-with-haus) captured
  18 states from actual Haus screens and nine from the isolated HeroUI fixture on 12 pages.
  The other 42 pages have no paired screenshots yet. The report also includes intermediate
  and reduced motion frames. The catalog rejected an outdated fingerprint, a missing pair
  and a truncated PNG in disposable copies. A headless browser checked search, filters,
  6,765 distinct links, 58 images and layout down to 390 pixels.

The first sweep missed real problems. Message text stays selectable without a field ring.
Right-click, the reaction grid and Escape keep menu focus in order. The Device and repository
pickers keep their 3.75-point icon insets. The color editor stays at its swatch. Inbox and
chat Decisions have distinct layouts. A tab owns its portrait and close target. Task activity
reveals its nested rows in both directions and skips the transition for reduced motion.

Independent review reproduced a click reaching an exiting panel, Command-K focusing behind
a picker, a reload losing the Sheet example and an early click on a hidden disclosure row.
The host now checks the actual hit view, dismisses the old picker before search, restores
selection from the whole scene and limits input to revealed rows. We also corrected the
reaction picker’s viewport clearance to 12 points with a 4-point trigger gap. The Kit check
covers 365 and 366 points of room and the shorter centered case. The paired button check
compares the rendered width during a press separately from the stable hit area. The primary button
measured 76 points on hover in both clients and 74 in Electron versus 73 in Gallery on press.

Kit uses the Haus squircle for ordinary buttons, including hover, press and keyboard focus.
The 10.8-point primary button measured 10.87 at rest and 10.78 on hover from rendered pixels.
The 8.1-point switch measured 8.26. Keep message bubbles, the compact prompt, Attach, Send,
sidebar Search and New round. Search and New are 30 points high with a 7.5-point gap.
The Gallery New menu uses local examples. Nova connects New task to Home. Creating a
Captain or Project from this menu still needs a connected journey.

Native text, search fields and SF Symbols differ from the web controls. The reaction
examples have different available space and open on opposite sides.
When neither side can fit the full grid, Kit reduces row spacing to keep the choices visible.
Check physical input methods, VoiceOver speech, system menus, multiple displays and frame
pacing with someone at the Mac.

### Sprint 3 · Daily chat

[Compare replies, reactions and files](parity/README.md#replies-reactions-and-files) on
the isolated Server. In both clients an inline reply keeps its parent after reload and
jumps beyond the latest 50 messages. Adding a reaction, reloading, removing it and reloading
again preserves the peer’s stickers in order. Two PNGs and three documents go from pending
to confirmed per client. The journeys check stored identity, order, bytes, visible controls,
zoom and movement to the second image. The Nova viewer also restores focus on Escape.

Review found that a retry after editing only surrounding whitespace could post the same
message twice. Compare the submitted text when deciding whether to reuse the nonce. A late
receipt must leave newer drafts and attempts alone. A media viewer reads files through the
original message even after that row leaves the page. Confirmation keeps the decoded
thumbnails and horizontal scroll position. A fractional viewport moved the last file by a
tenth of a point on confirmation. The strip now aligns to the display grid and the driver
checks equal offsets across the replacement.

At minimum window width Electron can focus a partially clipped first file after ArrowLeft.
Inspect `electron-strip-start.png` and the recorded measurement. Nova keeps both ends
reachable. The clients still differ in shell geometry, tab marks, Task details and viewer
backdrop. Physical drag and drop, trackpad zoom, save sheets and prolonged offline use
need separate proof.

### Composer, history and typing · 2026-12-17 UTC

The [composer replay](parity/README.md#composer-motion-and-recovery) compares 21 samples
in each direction, from a 46-point capsule to a 113.5-point expanded squircle. The largest
layout difference was under 0.008 points. The resting edges differed by at most one pixel
at 2×. Nova blends the curve during travel and reverses from the current frame. Review
caught a second application of disabled opacity after collapse. Compare the Send fill
against Electron during collapse and at rest.

Shift-Return adds a line in both clients. Nova also accepts Command-Return, which left
one line in the Electron run. Nova collapses on widening and scrolls a 49-line draft.
Electron stayed expanded after widening and its long draft extended above the window.
Check marked text with a physical input method.

Both clients restored a declined send with a human mention, Project link and file,
retried it once and kept the newer draft. The Server stored one message and the expected
bytes. Nova opened the posted Project with a pointer action and Return. Back restored
the draft. Review caught early file cleanup when a refresh confirmed a send beyond the
reader’s window. [The regression](Tests/NovaClientTests/chat-recovery.swift) checks both
arrival orders and late confirmation after failure with and without a newer draft.
Only a new submission can force the transcript to follow a pending row. A late confirmation
preserves the reader’s anchor. Skill suggestions still need a comparison with a Computer.

[History and typing](parity/README.md#history-and-typing) cover selection through a page
prepend, a parked viewport, a live reaction picker, the latest-message jump and a Captain
reply from the recording runner. Review kept Markdown blocks for the history selection
and Copy code checks, and shared radius steps for the Gallery-wide shape change. Code
coloring and live model execution remain outside these checks.

### Shared Mac controls · 2026-12-18 UTC

[Strata](../../docs/internals/strata.md#choosing-a-mac-control) assigns single choices
to KitPicker. Project and Machine (Gallery Device) now share one NSPopUpButton design.
Nova checks both directions through Project → prompt → Machine → Model, focus after
commands and the Computer ID saved on the Task. Gallery checks disabled and retired
popup cells. The Device pair compares Cloud and focus after commit. Electron's open
menu remains a reference. Check native tracking, Escape and spoken feedback live.
Home’s shell and Project icon still differ.

With VoiceOver enabled earlier, Gallery preserved Project through Space, Down and Escape. Tab
returned to the prompt. An accessibility write moved the divider from 566 to 593.
Review caught stale focus rings after dragging. Check arrows on the same responder.

Offscreen checks cover 54 pages and 209 variants in both themes. Split receipts and stepper
focus were fixed. Segment arrows move focus and Space applies the period. KitToggle handles
switches, checkboxes and icon toggles. Split and icon states still need pairs. Compare slider focus.
Command Escape clears before dismissal. Chat search pairs only the field. The 34th pair checks
Project search in New issue. Escape clears before closing. Review prompted a restored-list check.
The Gallery starts on all with a narrower trigger. Creation is local. Hover then Down in Issue
actions and Return on a hovered Project passed. Details checks focus isolation and dismissal. Check speech and IME separately.

### Resize and composer redraws · 2026-12-18 UTC

Kit reuses configured SF Symbols. When only the width changes, Nova retains Markdown
and native controls as TextKit reflows the transcript. Changes to messages, identity,
theme or Project links rebuild the content.

In two [2× offscreen runs](parity/README.md#composer-motion-and-recovery) on this Mac,
median resize took 10.06 and 13.39 ms, down from 32.15 ms on `dbf9d70e2`. Peak composer CPU
submission fell from 19.99 to 4.24 and 5.71 ms. All 42 motion crops and 213 Gallery images
matched the prior build byte for byte. Full-page drawing remains the largest resize cost.

The [live check](parity/README.md#composer-motion-and-recovery) exposed stale Metal
widths during resize. Nova sets the backing size before drawing and coalesces requests
until presentation. Review caught a false pass from counting frames alone. Require
visible shrink, growth and restoration. Reset pending work on visibility, backing
or GPU failure. Inspect actual presentation gaps separately from CPU times. Physical
dragging and changes between displays still need observation.

Review dropped a redundant view list and caught a check that widened the window before
clicking. The narrower reaction stays anchored and clickable. History checks selection,
reading position and Copy code across both widths. Attachments check focus after closing
the viewer. Replies and split panes also passed offscreen.

### Next workspace proof

Twelve of 43 inventory journeys have drivers. Ten passed offscreen in this sweep, including
seven chat journeys, Home, commands and split panes. The sidebar organization result
predates the new header. Keep `shell.tabs` pending until a foreground run
confirms that returning to the chat advances the read marker. Begin `shell.windows` with one
selected tab crossing between two windows and surviving reload. Check both pane orders
and selection. Only use foreground runs with explicit permission for desktop focus.
