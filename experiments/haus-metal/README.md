# Haus native experiments

## Haus Gallery

Run `./gallery.sh open` from this directory to build and launch the standalone component gallery.
The signed local app is `.build/Haus Gallery.app`. It requires macOS 26+, Xcode with the Metal
toolchain and Odin. The gallery opens to AI chat. Right-click Blippy’s message to reply or
react. Type in the composer, drop a file or press Return to send locally. The gallery uses
sample content. It never contacts a Server, reads dropped file contents or records audio.

In AI chat, type a short line and press Command-Return or Shift-Return. Backspace
returns to one line. In Sidebar → Workspace, click Search to filter sample destinations or
use + to try a local creation flow. Compare the round ends here with the standard
corners in Buttons. The [paired review](../../docs/internals/native-gallery.md#compare-with-haus)
links the captures to measured corners in both clients.

For a live preview run `./gallery.sh dev`. Use `./gallery.sh dev --background` to leave the
current app in front on the first launch too. An edit rebuilds the native app and replaces
the window after compilation succeeds. It keeps the page, variant, theme, type size, pause
setting, frame and minimized state. Drafts and open menus reset. Click the refreshed window
to bring back its Dock icon and Command-Tab entry. Close it to stop watching. A build failure
leaves the last working preview available.

Use Command-K to search for examples, Command-D to switch themes and Command-R to reset.
Tab moves between controls. Arrows move within groups. Control-Return opens contextual
actions. Space pauses the animation when the canvas has focus. The following checks leave
the desktop alone.

```sh
./gallery.sh check
./gallery.sh catalog  # Local HeroUI and HeroUI Pro source inventory
./gallery.sh verify pickers overlays  # Focused input checks
./gallery.sh verify
./gallery.sh review  # Paired Electron and Gallery crops with a disposable test Server
./gallery.sh drive 'AI chat' 'The unread badges are in.=>Reply' '@type=Looks good' @enter
./gallery.sh drive Presence Listening Ember Intensity=28 'Show grid'
./gallery.sh window-check
```

See the [architecture and Clay comparison](../../docs/internals/native-gallery.md) and the
[verification skill](../../.agents/skills/verify-haus-parity/SKILL.md). To add a component example,
run `./gallery.sh new 49-badge` and edit its new story. For the layout benchmark run
`comparison/run.sh`.

## Haus Metal Lab

A standalone Mac experiment in rendering a Haus conversation. No changes to the shipping clients.
Requires macOS 26+, Xcode with the Metal toolchain, Odin (tested with dev-2026-12) and the
repo's dev-port command for local Server access.

```sh
cd experiments/haus-metal
./build.sh
./run.sh
```

The build also creates a locally signed `.build/Haus Metal Lab.app`. Double-click it to run offline.
Click a person, scroll either column or pause the shader. Reduce Motion starts paused. The
simulation generates visible rows on demand from 100,000 logical positions and animates 50
synthetic activity levels. It measures scrolling cost, not storage or 50 real Agent executions.

With `bun run dev` running at the repo root, use `./run.sh --local`. This opens a loopback-only
development session and bootstraps the development Server as the iPhone client does. Credentials
stay in memory. Chat access is read-only, with the newest page first. The chat directory loads
once at startup. Reopen to see directory changes. Each message shows one line of plain text.
The decorative header is independent of Server activity.

## Ownership

- AppKit delivers input on the main actor. The C bridge borrows fixed-width values and arrays
  for a single synchronous call. Odin never retains Swift memory. `engine/workspace.odin`
  reduces a discriminated union of input and snapshot events into window state. Switching chats
  clears previous rows before starting the next read.
- `Sources/Lab/server.swift` owns the development session and the focused
  `chat.onMessageCreated` subscription through the existing HausTransport package. A matching
  notification and each stream connection invalidate the visible page. One active read and
  a dirty flag bound work during bursts. A cancelled selection cannot publish a late result.
  The page is authoritative. No event log or parallel message store.
- `engine/scene.odin` composes the workspace. `engine/ui` is the immediate-mode component
  library. Each component appends commands to a bounded canvas. Components have no network,
  device, clock or global state. Only visible rows plus partial edges emit commands.
- Swift resolves semantic text roles from the current snapshot and caches Core Text textures
  under a 16 MiB cost limit. The renderer consumes the display list in order. Metal draws
  the folded light field, avatars, surfaces, meters and text quads. Clipping separates the
  independently scrolling columns. A paused window redraws on changes.
- `--swift` substitutes the Swift visible-range and activity calculation. Both paths share
  the Odin component tree, Swift host and Metal pipeline. This controls the workload but cannot
  rank whole-language performance. The bridge layout and enum values must agree across
  `scene.h`, Odin and Swift. Keep this interface small.

## Design references

[Zed's GPUI ownership model](https://zed.dev/blog/gpui-ownership) separates observation and typed
events. [Codex App Server](https://openai.com/index/unlocking-the-codex-harness/) isolates the
agent protocol from UI clients. Haus already defines [focused events](../../specs/realtime-events.md),
so this client reuses them. [Orui](https://github.com/andzdroid/orui) illustrates immediate-mode
composition in Odin. [Diri's renderer](https://github.com/cristicretu/diri/blob/main/diri-odin/src/shader.metal)
inspired the experiment. The shader here is original.

## Verification

```sh
odin test engine -out:.build/engine-tests
./run.sh --bench
./run.sh --bench --swift
./run.sh --local --probe
./run.sh --smoke
```

Both benchmarks replay the same 6-point scroll steps at 2160 × 1400, warm up for 30 frames,
then measure 300 CPU submissions through GPU completion serially. Inspect the last frames
in `.build/odin.png` and `.build/swift.png`. The window smoke uses drawable presentation times
and checks selection and pause. Actual cadence depends on the display and power state.

Before considering migration, test variable-height rich messages, text selection and IME input,
accessibility, browser embedding, memory residency, cold start and long sessions.
