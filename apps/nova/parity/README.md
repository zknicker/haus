# Desktop parity

[The inventory](inventory.json) groups Electron journeys by [sprint](../PLAN.md).
Each `reference` starts at the repository root. It points to existing behavior
or the product contract. Add a row when you find a missing desktop journey.

- `uncovered` means there is no cross-client check yet.
- `candidate` means the journey has a driver. Only a fresh run can show parity.

Use the Mac toolchain, installed website dependencies, Chrome and PostgreSQL 16.
Each command builds Nova, typechecks the [driver](../../website/e2e/nova/journey.ts) and
starts the existing disposable E2E stack. Run one comparison at a time from the repo root.

Comparisons default to offscreen rendering. The [Electron test entry](../../website/e2e/nova/background.cjs)
keeps Electron windows hidden and unfocusable. Nova uses the same executable in a
separate `Nova Comparison.app` bundle with `LSUIElement` set before launch. AppKit creates
the view tree and leaves the window hidden. Both clients fail the run on activation.
Viewport checks establish that an item is within the rendered area. They say nothing
about desktop focus.

Only use `--foreground` when the person at the Mac has agreed to let the tests use
their screen and keyboard focus. The sidebar sheet and unread journey require this mode.
Without the flag, both commands exit before launching any apps. The result records
`foreground` so a hidden run cannot be mistaken for foreground evidence.

Successful results include the Git revision and whether the working tree had changes.
Nova comparisons also hash the executable and Metal library and reject a build that
changes during the run. A dirty result describes that local build. Rerun on a clean
revision before citing the commit alone.

## Live messages

Run `apps/nova/nova.sh compare chat.all` to [compare delivery](../../website/e2e/nova/chat.spec.ts).

1. Nova opens `#all`, subscribes and finishes its first read. Only then can Electron send.
2. Nova reads Electron’s unique text in the visible transcript and sends a second marker
   through the native composer. Electron must receive the reply before reload.
3. Relaunch Nova and reload Electron. Compare visible text, message IDs and order against
   PostgreSQL. Count both markers across every chat to catch duplicates or a wrong recipient.

Open the printed `apps/nova/.build/parity/<run-id>/` directory. `result.json` records the
outcome, Server rows and Electron IDs. `nova.json` records the visible native rows after
relaunch. Inspect `nova-dark.png` from the live exchange, then `nova.png` and `electron.png`
after recovery. Nova captures composite the Metal scene and native controls. Electron uses
a renderer screenshot. The earlier `ready` file only signals subscription readiness.

## Composer motion and recovery

The [offscreen profile](../Sources/Nova/composer-profile.swift) writes `nova-profile.json`
beside the replay. It times individual TextKit insertions, line changes, CPU submission
and GPU execution for two transitions stepped at 1/120 s. Resize samples include layout,
allocating a 2× render target and submitting the redraw. Separate layout and render samples
exclude target allocation. The hidden window must pause and submit no display frames,
including during a 500 ms idle interval. Compare raw milliseconds on the same Mac. Display
pacing, input-to-screen latency, power use and spoken feedback need separate observation.

For a live display check, use `apps/nova/nova.sh compare chat.composer --live-pacing`
only with permission to show a window. After the hidden measurements Nova briefly shows
a click-through window without activating. Electron stays hidden. Leave Reduce Motion as
configured. If enabled, the motion check reports it cannot run.

Inspect `nova-pacing.json` for the display maximum, scale and Metal presentation timestamps
relative to each phase. A sample without `presentedMs` never reached the display. Compare
successive presentation times and count distinct displayed widths. The resize sweep requests
32 width changes on display link ticks. It exercises real window resizing without a physical
drag. A completed recording does not guarantee a specific frame rate.

Run `apps/nova/nova.sh compare chat.composer`. Open the printed directory's `index.html`.
Scrub the real screenshots from each client through expansion and collapse. The
[driver](../../website/e2e/nova/composer.spec.ts) samples both clocks every 15 ms, compares
the shell, text, Attach and Send positions, and measures rendered edge pixels at rest.
It checks the shell curve at rest and each action's curve throughout. When a long draft
clears, compare the disabled Send fill after 45 ms and at rest with Electron's empty
composer. Nova blends the shape between endpoints. The replay measures layout and rendering at chosen times.
Display pacing needs an attended run.

Use the evidence links for Shift-Return, Command-Return, a long draft and the
[recovery case](../../website/e2e/nova/composer-recovery.ts). A disposable Project with
no assigned Captain rejects the first send. Restore a human mention, Project reference
and attachment, retry with the same nonce, then recover the newer draft. Check the
single committed row and attachment bytes. Nova also opens the posted Project by
link action and Return and verifies that Back restores the draft.

## History and typing

- [`chat.history`](../../website/e2e/nova/history.spec.ts) inserts 120 messages. Select
  a heading next to nested lists, code and a link. Check the selection and scroll offset
  after an older page arrives and as Nova narrows to 720 points and back. Check `nova-before-prepend.png` and
  `nova-code-copied.png` for the reading position and Copy feedback. The Copy button
  stays inside the panel. Compare behavior on incoming messages, a growing draft and
  Send. Nova leaves the chat and goes Back both while reading and while following. It
  checks the bottom inset, moves 8 and 12 points from the end, then sends a pixel wheel
  event with the message toolbar visible. Inspect `nova-hover.png`, `nova-scrolled.png`
  and both `*-history.png` captures. Check `nova-history-picker.png` for a reaction picker
  that kept its target and keyboard focus during a peer post.
- [`chat.engagements`](../../website/e2e/nova/engagements.spec.ts) uses the isolated
  Server's recording runner. Check a Captain's typing label, leave and return while it
  is active, then observe an interim message and the final reply. The `*-engagement-live.png`
  and `*-engagement-settled.png` captures show the space reserved above the composer.
  Nova also holds a draft and caret through the final reply. Use **View turn details**
  on the reply to inspect its run (see `nova-engagement-menu.png`). Escape closes it.
  Return on the Captain’s name inserts a mention. Undo restores the prior draft.
  A second activation checks replacement of an unfinished @ query.
- [`agent.turn`](../../website/e2e/nova/turn.spec.ts) streams a journal for a recording
  runner on the disposable Server. Keep an expanded tool focused while new evidence
  arrives, scroll up, hide the app and reconnect. Compare the expanded tool in both
  clients. Nova also declines Stop by Return and Escape, then explicitly stops the
  fixture Agent and starts it again from its profile. Check `nova-stop.png` and
  `nova-stopped.png`. Stop affects all chats and child Task agents. Starting one
  Agent does not restore cleared queues or restart children.

## Replies, reactions and files

Run `apps/nova/nova.sh compare` with one of these journey names. Each run uses an
isolated channel and checks the visible result against the Server.

- [`chat.replies`](../../website/e2e/nova/replies.spec.ts) sends two inline replies to
  the same message. Check each author, parent, root and chat. Move the parent outside the
  latest 50 messages, restart, then jump back from the quote in each client. In Nova,
  read forward one page without moving the anchor and return to the latest message.
- [`chat.reactions`](../../website/e2e/nova/reactions.spec.ts) starts with two reactions
  from a peer. Use the context picker to add your own thumbs-up. Restart, remove it and
  restart again. Compare each actor, emoji order, visible labels and checked states. Nova
  checks that the new actor stamps before acknowledgement and that confirmation and reload
  stay still. Inspect `nova-stamp.png` and `nova-impact.png` at 65 and 355 ms. Resize and
  removal must preserve focus on the surviving sticker.
- [`chat.attachments`](../../website/e2e/nova/attachments.spec.ts) sends two images and
  three text files per client. Check the pending rows, stored IDs, file hashes, order and
  type. Reload, traverse the strip and compare viewer navigation and zoom. Inspect
  `electron-strip-start.png` and `nova-strip-edge.png` at each minimum window width.
  Nova compares offsets on the display’s pixel grid and records raw point values.
  The result records whether Electron clips the first file. A successful delivery and
  viewer check alone cannot establish layout parity at minimum width.

## Start a Task on Home

Run `apps/nova/nova.sh compare shell.home` to [compare Task starts](../../website/e2e/nova/home.spec.ts).

1. Electron creates the planning Project. The isolated fixture supplies a second
   offline Machine and model metadata. There are no provider credentials or live turns.
2. Each client selects planning, Studio Mac and GPT-5.6 Terra, then submits its own
   unique prompt. Nova checks both directions through Project, prompt, Machine and Model,
   popup accessibility and focus after dismissing commands. Both clients search for an
   absent model, clear the query, dismiss, reopen, and choose Terra with the keyboard.
   Nova also exercises pointer input and rejects a stale accessibility row. Both clients
   must keep Home open and select the new Task in the next tab.
3. Match the visible first message, Task, short ID, chat, Project, Machine, model and
   default effort to PostgreSQL. Require two distinct Tasks and one row per prompt
   across all chats. Inspect `*-model.png`, `*-home.png`, `electron.png`, `nova.png` and the JSON files.

This covers creation. It leaves Agent execution, custom effort, repositories, branches,
Task details and physical picker interaction for separate checks.

## Commands with the sidebar hidden

Run `apps/nova/nova.sh compare shell.commands` to [check navigation](../../website/e2e/nova/commands.spec.ts).

At 1440 × 960 the check first records the sidebar toggle, Home tab face, new tab button,
Search, New and #all in that order. Compare the two `*-band.json` files for x, y, width and
height in points. A difference above one point fails the check. Inspect `*-sidebar.png`
and `*-new-tab.png` for type, icons and contrast. The tab face includes its close action.
Nova also checks the account menu, row actions and resizing through accessibility.
The test clicks the plus through the native hit path and checks address focus. Use
`browser.tabs` for loading a local site and navigating its history in the main and split panes.
These offscreen checks exclude system window controls and physical window dragging.
New tab opens a blank address field. Recent sites, suggestions and restoring a closed
website are still missing. The account menu exposes Appearance, notifications and
reconnect when offline. Compare the page inside the card separately from the shell.

1. Seed one file under Haus. Hide the sidebar. Search for Drive through Command-K.
2. Use the five section shortcuts and Back. Require the sidebar to stay hidden, one
   tab and the correct selected icon at every step. Check the empty Inbox, a named
   issue, an unarchived Task, all three folder counts and both Captains in Activity.
3. Compare the `*-menu.png` and final Drive captures. Nova also verifies that a tab
   shortcut cannot divert typing while the menu is open and Escape restores a draft
   selection. The check dispatches key equivalents inside the app.

## Sidebar order and folders

Run `apps/nova/nova.sh compare shell.sidebar --foreground` to [compare organization](../../website/e2e/nova/sidebar.spec.ts).

1. Press Space, Down, Space on the first Project and the first Captain in each client.
   Check the new order and that `#all` stays first. Nova also cancels a move with
   Escape and checks that focus follows the same Project back.
2. Use Blippy’s menu to create a folder. Check ownership and the exact Captain ID in
   PostgreSQL. Reload Electron or start Nova in a new process. Verify the saved rows.
3. Delete the folder and check that the original two Captains appear together in the
   saved order. Check the empty Server result before starting the next client.

Inspect `*-ordered.png`, `*-restored.png` and the final pair alongside the two JSON
observations. The check compares Projects and Captains while both apps show Home.

## Tab history, drafts and unread messages

Run `apps/nova/nova.sh compare shell.tabs --foreground` to [compare channel navigation](../../website/e2e/nova/tabs.spec.ts).
Keep the Mac unlocked and let each app have focus. An inactive window can leave a
message unread for the wrong reason, so the comparison checks foreground state.

1. In each app, leave an unsent draft in `#all`, Shift-click `#product`, click
   `#automations` in place and go Back to `#product` in the second tab.
2. Send one unique message from a fixture peer into the hidden `#all`. Capture
   `electron-hidden.png` or `nova-hidden.png` with one unread and confirm PostgreSQL
   still has the original read sequence. Close Electron before giving Nova its turn.
3. Switch back to the first tab. Check that the message ID is visible, the draft is
   intact and absent from Server history, and the read sequence advances to that
   message. Inspect `electron.png`, `nova.png`, `nova.json` and `result.json`.

The native driver signals readiness and the hidden badge separately. Only the Server
check releases the native driver to reveal the chat. An interrupted run stays incomplete.

## Two windows

Run `apps/nova/nova.sh compare shell.windows` for the [window handoff](../../website/e2e/nova/windows.spec.ts).
The harness suppresses Electron’s explicit window raise in the isolated process.
The native app stores its snapshot in the evidence directory.

1. Move the selected Project through each app’s tab menu. Verify the source now
   has two tabs and the target receives the moved tab. Add another tab to the
   second window and select the first tab in each window.
2. Compare order and selection after reloading both Electron renderers and starting
   a new Nova process. Compare Nova’s IDs and drafts before and after. Check that
   neither draft reached the Server. Inspect the `*-second.png` pair and `nova-captain.png`.
3. Check physical dragging, simultaneous selection and focus between real windows
   separately. A menu transfer cannot prove these.

## Live page beside a chat

Run `apps/nova/nova.sh compare shell.panes` to [compare a split](../../website/e2e/nova/panes.spec.ts).
The fixture serves one page on the loopback port from `dev-port 2`. A peer posts its URL.
Electron activates the link in the actual desktop renderer. Nova checks the link’s position,
URL and native text hit target before invoking AppKit’s link action.

1. Leave a draft in `#all` and open the page beside it. Change the left pane to `#product`
   and check that its composer is empty. Go Back and check the complete original draft.
2. Keep the same live web view, title and URL across all three observations in each app.
   Require one GET per app, one matching Server message and no message containing the draft
   in any chat. Nova also exercises the divider and closes the final web tab.
3. Compare `electron.json` and `nova.json`. Inspect each client’s `*-product.png` and
   returned `#all` screenshots. Electron’s native page isn’t in its renderer screenshot.
   `electron-frames.json` pairs each separate page capture with its actual window bounds.
   Nova composites WebKit’s own snapshot into the Metal and AppKit capture.
4. Nova swaps sides, resizes and checks focus in both orders before saving the
   workspace. Compare `nova-swapped.png` and `nova-restored.png` across process launches.
   The restored page loads once more. Check the divider, editor text and focused pane.

Use [Strata’s evidence rules](../../../docs/internals/strata.md#what-counts-as-parity).

## Chat and Captains

Run each command separately with the isolated harness. Check both captures and the
record IDs in each result. Only the test Server receives writes.

| `./nova.sh compare` argument | What to inspect |
| --- | --- |
| `chat.project` | Create and send, archive, read the message and restore. Compare the archive pair. Nova keeps other tabs and shows recent text in a panel. |
| `chat.dm` | From a new Captain's sidebar menu, read the profile before and after the first DM. Check focus return and the saved values. |
| `chat.search` | Filter out the target, include it again and open the matching ID beyond the initial history. Compare the search pair and final position. |
| `chat.realtime` | Observe remote Project creation and archival in Nova. Withhold three events, restart the isolated Server, check message order and both drafts, then deliver another live message. |
| `rich.references` | Type a Captain and Project reference, send, reload and follow both links. Nova opens the profile over chat. Electron opens a Captain panel. |
| `agent.profile` | Create a Captain with a test Computer and recorded model catalog. Reopen the profile and check the Project, Machine and model. No Agent execution is exercised. |

## Agent work and Decisions

| `./nova.sh compare` argument | What to inspect |
| --- | --- |
| `agent.decisions` | Open an Inbox row by keyboard, answer once, then inspect the original chat and open count. |
| `agent.tasks` | Check the origin and subtasks, archive the Task and return focus to its message. |
| `agent.claims` | Change status and assignee from the chat chip and check the saved state after reload. |
| `agent.activity` | Choose one Captain, reload, inspect the same turns and open details. Nova shows a dialog. |
| `work.issues` | Link a Task, move the card and confirm the status in the list. Nova opens the board from an Issue. |
| `agent.turn` | [Inspect live tools, reconnect and test Stop and Start](#history-and-typing) with a recording runner. |

## Captains, settings, Drive and browser

| `./nova.sh compare` argument | What to inspect |
| --- | --- |
| `agent.reminders` | Read a scheduled reminder and open the result from execution history. |
| `agent.triggers` | Create a webhook, send a test fire, inspect its history and disable it. |
| `agent.skills` | Check the selected Captain receives the skill and the other Captain does not. An isolated Computer fixture reports inventory and receives the request. |
| `settings.usage` | Check one week and one month against Server token totals and switch Captains. |
| `settings.appearance` | Change theme, mode and text size across two windows. Check a locked theme and persisted settings. |
| `desktop.notifications` | Nova records delivery locally and routes a click through the normal handler. Check default off, deduplication and recovery. Electron shows the same messages. OS permissions and banners remain untested. |
| `drive.files` | Check row selection, Shift-Down, context actions and the Server files after upload and move. Nova uses private pasteboards at the drop handler. Physical drag tracking is untested. |
| `drive.revisions` | Compare text, restore the earlier revision and verify the new revision’s checksum. |
| `drive.sharing` | Nova copies to a private pasteboard. Electron uses a Server-issued link and disables it. The system clipboard stays untouched. |
| `browser.tabs` | Sign in to a loopback site, step history and check cookie isolation. Electron uses site history. Its web pane is captured separately in `electron-site.png`. Nova uses window buttons with an ephemeral comparison profile. Cross-launch sign-in is untested. |
| `rich.pages` | Read an inline visual and open its page card. Nova uses an isolated viewer and blocks outgoing navigation. |

## Live Task checks

These offscreen runs spend model credits and leave real Tasks on a dedicated development Server.
From the root, export a fresh `HAUS_DEV_STACK_ID=nova-<id>-proof` in both terminals using
lowercase letters and digits for the id. In the first run
`HAUS_MCP_ALLOW_PRIVATE_NETWORKS=true bunx varlock run -- node scripts/run-dev-stack.mjs web --no-watch`.
Connect the model in that Website’s Settings → Models. In the second terminal set
`HAUS_AGENT_TESTS_MODEL` to `codex/terra` or `claude-code/opus` and export it.
Run `apps/nova/nova.sh live smoke` for tools, `live interrupt` for Stop and Start,
`live recover` for Start after closing details or `live code` for an inline Decision and
SQLite fix with a simulated draft. Each relaunch checks the reply and unsent draft.
Inspect the printed evidence directory. Only a completed check writes `result.json`.
