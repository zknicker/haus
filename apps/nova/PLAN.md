# Haus Nova delivery plan

[Strata](../../docs/internals/strata.md) governs architecture and review.
[The inventory](parity/inventory.json) maps individual behaviors to Electron references.
Keep this file as the handoff across agents and context resets. The lead integrates one
journey at a time. Assign separate file ownership and a proof to each bounded task.

| Sprint | User outcome | Exit evidence |
| --- | --- | --- |
| 1 · First conversation | Open the Mac shell and exchange messages with Electron in #all | Isolated send, read, reload, screenshots and Server record comparison |
| 2 · Workspace | Navigate the real sidebar, commands, history, tabs, splits and windows | Reopen workspace and recover the correct destination, focus and draft. Spike browser compatibility early |
| 3 · Daily chat | Read and author rich conversations, replies and attachments | Long history, selection, input methods, reconnect, offline and retry journeys |
| 4 · Agent work | Manage Captains, Tasks, Decisions, Work, Search and notifications | Handoff and completion observed from both clients |
| 5 · Content | Use Drive, artifacts, web pages and file previews together | Browser isolation, navigation, persistence and content comparisons |
| 6 · Mac beta | Sign in, use settings, update and recover reliably | Account, accessibility, energy, launch, release and rollback proof before distribution |

## Sprint 1 handoff

`chat.all` ran successfully in an isolated fixture on 2026-12-17 UTC. Both clients received
one live message from the other. After restarting Nova and reloading Electron, the two
visible rows matched the Server’s IDs and order. Disabling the message-created refresh
made the live read fail. Restoring it made the journey pass again. Rerun
[`./nova.sh compare chat.all`](parity/README.md) to obtain current evidence.

The independent review caught a duplicate that could escape counting in a different
channel, offscreen Electron text and a transparent capture. The driver now checks all
three. We removed an unreachable read-only view, reused Apple request types and verified
both appearances. A second review found no remaining blockers.

At the end of Sprint 1, 1 of 42 inventory journeys had passed. Nova shows the latest
page of active channels on the worktree Server. Drafts last for the app session. Keep
Electron shipping while rich content, older history, sign-in and distribution are open.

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

The original driver showed both apps on every run. Electron now uses a hidden,
unfocusable window. A separate background bundle prevents Nova from taking desktop
focus during startup. On 2026-12-17 UTC the offscreen Home, split-pane and live chat
comparisons all passed. An independent macOS observer recorded zero client activations
and found no active test app in 459 samples. Both desktop-only commands returned exit
code 2 before launch without `--foreground`. The sidebar evidence above predates this
gate. Keep the foreground runs pending until the person at the Mac explicitly opts in.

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
A second review found no remaining blockers. Failure captures exposed slow startup
and an unreliable folder selector. Wait for the tab strip and read visible file counts.

The sections show Server reads. They omit issue editing, Decision answers, browsing
folders and paging back through Activity. Keep those journeys separate.

### Gallery sprint · 2026-12-17 UTC

[Haus Gallery](../../experiments/haus-metal/README.md) now opens on AI chat. Its 54 pages
cover 195 variants from controls through assembled conversation and workspace views.
[Strata](../../docs/internals/strata.md#native-controls-and-the-gallery) defines the input
contract. Nova and Gallery share prompt geometry, the Home text editor, tab controls, split
limits, row selection, badges and generated Haus design tokens. Demo changes stay local.

- `./gallery.sh verify` traversed both themes, captured 117 images and exercised 1,115
  individual actions across variants at 1080 × 700 with larger text. This count includes
  repeated actions. Focused checks exercised marked text, keyboard, menus, pasteboard,
  drag, modal containment and accessibility actions. `window-check` and the 34 documented
  example journeys passed offscreen. An attempted click on disabled Done failed as intended.
- Input review found clipped sends, lost reply and file context, stale menu focus, a cancelled
  draft returning and ambiguous control names. The host now measures receipts with TextKit,
  keeps the sent context and restores focus by identity. The driver can address a control
  and a variant separately.
- Architecture review found two versions of a tab close control, inconsistent Decision rules
  and a padding click that reached the editor only in Gallery. Both apps now use Kit hit
  geometry and tabs. Inbox lists open Decisions for the viewer and removes answered ones.
  The review also removed a stale Home bridge field and corrected device permissions,
  unread badges and filters.
- After `./nova.sh check`, fresh offscreen `chat.all`, `shell.panes`, `shell.home` and
  `shell.commands` comparisons passed. Review caught that opening a chat can focus the input
  before the test click. The chat and Home drivers now clear focus, click the padding and
  require focus to return before typing. The runs compare outcomes. The captures still show different shell geometry and Task
  details. Bring the gallery's portraits, attachment previews and reply context into the
  connected transcript in Sprint 3. Gallery stories add no parity inventory credit.

Live VoiceOver speech, physical input methods, native popup presentation and foreground
focus remain unverified in this sprint. Reserve desktop checks for an attended session.

### Gallery interaction review · 2026-12-17 UTC

The first sweep verified that controls worked in isolation. It missed pointer focus on a
message, cramped picker icons, displaced popovers, static activity and different Decision
and tab designs. Use the [paired review](../../docs/internals/native-gallery.md#compare-with-haus)
and [Strata review process](../../docs/internals/strata.md#reviewing-an-interaction) on each change.

- `./gallery.sh review` records 12 dark states across seven pages against the running
  Electron app. The other 47 pages have no paired capture yet. Expand the same driver as
  those surfaces change. A captured state still needs visual and interaction review.
- `./gallery.sh verify` exercised 1,116 actions across 195 variants and 54 pages. Both
  themes, 35 example journeys, the window check and disabled-action rejection passed.
- The Device and repository pickers have 3.75-point insets. Clicking a message preserves
  selection without a pointer ring. A secondary click opens the in-window actions and emoji
  grid. Escape returns through the menu to the message. Color editing stays by the swatch.
  The Decision in chat and the Inbox card use separate layouts. Active tabs contain their
  mark and close target. Task activity now reveals its rows in both directions.
  Pixel sampling caught an extra active-tab hover wash and the wrong Decision foreground.
  Both dark captures now show `#18181B` on the active tab and `#0485F7` on the actions.
- Independent review caught a double-click masking the first click, unchecked images,
  duplicate tab focus, misplaced reaction overflow and overlapping activity steps. The
  checks now record the first gesture, decode every linked image, focus the second of two
  identically named tabs and exercise the crowded states. The two emoji views share a grid.
  Follow-up review reproduced two more failures. Closing a selected tab now chooses the right
  neighbor then the left. At 55 ms a click on a still-hidden step can no longer open it.
- Differences still open for review include SF Symbols and font rendering, ordinary AppKit
  menus and the 220 ms Metal easing. The samples use different Captains and adjacent messages,
  which affect the Inbox tint and grouped corners. Check real input methods, spoken VoiceOver,
  window focus, system menu placement and frame pacing with someone at the Mac.
- The four hidden client comparisons cover behavior. The connected client still has a
  different shell, tab marks and last-tab behavior, lacks rich transcript attachments and
  omits Task details. This review adds no connected workflow credit.

### Next workspace proof

Five of 42 workflows now have comparison evidence. The remaining workspace work is
`shell.tabs` and `shell.windows`. For tabs, verify the read marker on a real foreground
return. For windows, begin with one selected tab crossing between two windows and
surviving reload. Verify each pane’s order and selected tab against Electron. Leave
window activation, native sheets and drag checks for an explicitly approved desktop run.
