# Haus Nova

Run the native Mac client beside the Electron app. Nova is a local development build.
It opens Home and supports starting a Task and reading and sending plain text on one Haus Server.

## Launch

Use macOS 26 or later, a Metal-capable Mac, Xcode with its Metal toolchain, Odin,
`dev-port` and the [Haus development setup](../../docs/operations/development.md).

1. Start `bun run dev --headless` at the repository root. An existing `bun run dev` works too.
2. From this directory, run `./nova.sh open`. The signed local bundle is
   `.build/Haus Nova.app`. It connects to this checkout’s loopback Server on `dev-port 3`.

## Home and conversations

Choose a Project, Machine and model on Home. Type a prompt and click Send or press
Return. Shift-Return inserts a line break. A successful start opens the Task beside
Home. Click the compose icon beside the tabs or choose Go → New Task to return to Home.
The worktree Server owns real writes. With an attached Computer, a Task can start an
Agent turn. Use the isolated comparison below for an inert demo.

Click a conversation, type a message and press Return or click Send. Messages and read receipts
go to the worktree Server. The latest visible message counts as read while the window has
focus. A hidden channel can still gain an unread badge.

## Commands and sidebar

- Press Command-K or click the magnifying glass. Search for a section, chat or active
  Task. Use the arrow keys and Return to open it. Escape returns to your draft.
- Control-Command-S hides or shows the sidebar. The rail stays visible. Option-Command
  plus 1 through 5 opens Inbox, Work, Find tasks, Drive or Activity in the current tab.
  Find tasks shares the Work icon. Use Command-[ to go Back.
- These section pages are read-only. Nova shows open Decisions, issues, unarchived
  Tasks, Drive root counts and recent Agent turns. Use Command-R for a fresh read.
  The command menu searches destinations on this Server. It doesn’t search messages.
- Choose Go → Focus Sidebar, then use the arrow keys. Return opens the row.
  Space picks up a Project or Captain, the arrows move it, Space drops it and
  Escape cancels. `#all` always stays first. Order is local to this Mac.
- Right-click a Captain and choose Move to folder. A new folder can include the
  Captain in one step. Right-click a folder to rename or delete it. Deleting a
  folder returns its Captains to the main list.
- Click Captains or a folder to fold or expand it. Folding stays local. Folders
  belong to your account on the worktree Server.

## Conversation tabs

- Click a conversation to navigate in place. Shift-click opens it in a selected tab.
  Command-click or middle-click opens a background tab.
- Use Command-[ and Command-] for Back and Forward in the selected tab. Command-R
  refetches the conversation. Each chat keeps its draft for the app session.
- Command-1 through Command-8 select by position. Command-9 selects the last tab.
  Command-Option-Left and Right cycle through the row.
- With multiple tabs open, Command-W closes the selected tab. Middle-click closes the
  tab under the pointer. Command-Shift-T restores the last closed tab with its history.

Click an explicit web link in a message to open a web page beside the chat. Drag the divider
to resize the panes. Sidebar navigation changes the chat while the page stays open.
Closing the last web page restores the full-width conversation.

The current build opens one window and keeps at least one left tab. Home keeps a
single unsent prompt within this window. Moving tabs between windows, rich chat,
the Task details pane and a full browser toolbar remain on the plan. The browser
has only been exercised with local test pages.

## Verify

`./nova.sh check` compiles each Odin feature with Haus Kit, builds the shell and the Swift
packages, tests tab history and Task retries, compiles Metal and verifies the signature. Run
`./nova.sh compare <journey>` for an [isolated desktop comparison](parity/README.md).
Choose `chat.all`, `shell.home`, `shell.commands` or `shell.panes` to compare both clients offscreen.
The `shell.sidebar` and `shell.tabs` checks require `--foreground` because they use a real
sheet or active window. These checks bring apps to the front and need an idle, unlocked Mac.
See [Strata](../../docs/internals/strata.md)
for ownership, review and evidence rules, and [the sprint plan](PLAN.md) for scope.
