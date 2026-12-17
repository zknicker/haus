# Haus Nova

Run the native Mac client beside the Electron app. Nova is a local development build.
It opens `#all` and supports plain-text messages in active channels on one Haus Server.

## Launch

Use macOS 26 or later, a Metal-capable Mac, Xcode with its Metal toolchain, Odin,
`dev-port` and the [Haus development setup](../../docs/operations/development.md).

1. Start `bun run dev --headless` at the repository root. An existing `bun run dev` works too.
2. From this directory, run `./nova.sh open`. The signed local bundle is
   `.build/Haus Nova.app`. It connects to this checkout’s loopback Server on `dev-port 3`.

Click a channel, type a message and press Return or click Send. Command-R reloads the
current conversation. Switching channels keeps a draft until you close the app. Messages
you send here write to the worktree Server.

## Verify

`./nova.sh check` compiles each Odin feature with Haus Kit, builds the shell and the Swift
packages, compiles Metal and verifies the signature. `./nova.sh compare chat.all` includes
that build and runs the [isolated desktop comparison](parity/README.md). No running
development stack is needed for the comparison. See [Strata](../../docs/internals/strata.md)
for ownership, review and evidence rules, and [the sprint plan](PLAN.md) for scope.
