# Haus Nova

Run the native Mac client beside the Electron app. Nova is a local development build.
It opens `#all` and supports plain-text messages in active channels on one Haus Server.

## Launch

Use macOS 26 or later, a Metal-capable Mac, Xcode with its Metal toolchain, Odin,
`dev-port` and the [Haus development setup](../../docs/operations/development.md).

1. Start `bun run dev --headless` at the repository root. An existing `bun run dev` works too.
2. From this directory, run `./nova.sh open`. The signed local bundle is
   `.build/Haus Nova.app`. It connects to this checkout’s loopback Server on `dev-port 3`.

Click a channel, type a message and press Return or click Send. Messages and read receipts
go to the worktree Server. The latest visible message counts as read while the window has
focus. A hidden channel can still gain an unread badge.

## Channel tabs

- Click a channel to navigate in place. Shift-click opens it in a selected tab.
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

The current build opens one window and keeps at least one channel tab. A fresh launch
starts on `#all`. Home, moving tabs between windows, rich chat and a full browser toolbar
remain on the plan. This prototype has only been exercised with local test pages.

## Verify

`./nova.sh check` compiles each Odin feature with Haus Kit, builds the shell and the Swift
packages, tests tab history, compiles Metal and verifies the signature. Run
`./nova.sh compare chat.all`, `./nova.sh compare shell.tabs` or `./nova.sh compare shell.panes`
for an [isolated desktop comparison](parity/README.md).
Each one builds Nova and starts its own fixture. Keep the Mac unlocked for focus checks.
See [Strata](../../docs/internals/strata.md)
for ownership, review and evidence rules, and [the sprint plan](PLAN.md) for scope.
