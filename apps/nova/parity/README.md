# Desktop parity

[The inventory](inventory.json) groups Electron journeys by [sprint](../PLAN.md).
Each `reference` starts at the repository root. It points to existing behavior
or the product contract. Add a row when you find a missing desktop journey.

- `uncovered` means there is no cross-client check yet.
- `candidate` means the journey has a driver. Only a fresh run can show parity.

Use the Mac toolchain, installed website dependencies, Chrome and PostgreSQL 16.
Each command builds Nova, typechecks the [driver](../../website/e2e/nova/journey.ts) and
starts the existing disposable E2E stack. Run one comparison at a time from the repo root.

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

## Sidebar order and folders

Run `apps/nova/nova.sh compare shell.sidebar` to [compare organization](../../website/e2e/nova/sidebar.spec.ts).

1. Press Space, Down, Space on the first Project and the first Captain in each client.
   Check the new order and that `#all` stays first. Nova also cancels a move with
   Escape and checks that focus follows the same Project back.
2. Use Blippy’s menu to create a folder. Check ownership and the exact Captain ID in
   PostgreSQL. Reload Electron or start Nova in a new process. Verify the saved rows.
3. Delete the folder and check that the original two Captains appear together in the
   saved order. Check the empty Server result before starting the next client.

Inspect `*-ordered.png`, `*-restored.png` and the final pair alongside the two JSON
observations. The check compares the sidebar. Electron opens Home and Nova opens
`#all`, so their main pages and read positions can differ.

## Tab history, drafts and unread messages

Run `apps/nova/nova.sh compare shell.tabs` to [compare channel navigation](../../website/e2e/nova/tabs.spec.ts).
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

Use [Strata’s evidence rules](../../../docs/internals/strata.md#what-counts-as-parity).
