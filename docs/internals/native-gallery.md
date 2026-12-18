---
summary: Haus Gallery, the standalone Odin and Metal component workbench, its layout decision, agent workflow and adaptation of Lauren Tan’s Dune principles.
read_when:
  - adding a native component or gallery example, changing Odin, Metal or AppKit interaction, or comparing Clay and custom layout
  - changing native gallery discovery, verification, feature ownership or agent instructions
---

# Haus Gallery

[Open the project](../../experiments/haus-metal). The gallery is a separate executable alongside
the conversation experiment. [Haus Nova and the gallery](strata.md) share Haus Kit. The gallery uses local
fixtures, including simulated voice and agent activity. Start in AI chat. Type a draft,
right-click a message, choose Reply, attach the sample and press Return. The receipt keeps
both the reply target and the file. Open the gallery with `./gallery.sh open` only when
someone wants to use the window. For unattended work, use the commands below.

## Explore the five layers

The **Layers** menu groups the same stories as the sidebar. Every discovered story appears
once, under the layer assigned to its group in `gallery/catalog/catalog.odin`.

| Layer | Try |
| --- | --- |
| Foundations | Compare type, shape, spacing, material, color and motion in both themes. |
| Primitives | Use Buttons, Text fields, Select & menus, Date & time and Selection. |
| Composites | Send a reply in AI chat, use the Home composer or move a card in Work board. |
| App shell | Open App shell, Sidebar, Workspace tabs, Browser toolbar or Search & commands. |
| Interaction | Explore context menus, sheets, alerts, loading and activity feedback. Keyboard, focus and accessibility also run throughout the gallery. |

In **App shell**, start a draft with Blippy. Command-Return adds a line. Press Command-K,
search for Launch and press Return. Tick a checklist item, open the split and drag its
divider. Close the Launch tab to return to your draft. The brief stays open. Use Space
and the arrow keys to reorder favorites. Use Shift-Command-K to search Gallery from
inside the workspace. Switching variants starts a new fixture.

This local composition shares the AI chat story and Kit controls. Nova owns live records,
window restoration, tab transfers, website sessions and system delivery. Use the
[Nova comparison guide](../../apps/nova/parity/README.md) for those app journeys.

## Live preview

Run `./gallery.sh dev` for an interactive development session. Add `--background` to keep
the first launch behind the current app. The [watcher](../../experiments/haus-metal/gallery/dev.ts)
rebuilds into alternating directories. A successful compile replaces the app in the background.
Click its window to activate it and restore its Dock icon and Command-Tab entry. The page,
variant, appearance, type size, playback, frame and minimized state carry over. Drafts, menus
and sheets reset. A compiler error leaves the last working window in place. Close the window
or stop the watcher to end the session.

## Find a component

Run `./gallery.sh catalog` after worktree setup. Open `.build/hero-catalog/index.html`
to search the installed HeroUI and HeroUI Pro exports, find Haus source locations and see
the native story, interaction, outstanding work and focused check. The same directory has
`catalog.json` for agents. The scan distinguishes runtime exports, type imports, statically
recognized use sites and test fixtures. Export counts include utilities and compound parts.

The [maps](../../experiments/haus-metal/catalog/interactions.ts) cover the families in use in
Haus. When the scanner reports a new family, find its actual product interaction and add it
to the forms, OSS or Pro map. Leave the page or group absent when it has no example or proof.
Update the map when the journey changes. A passing group covers its recorded behavior.
It does not establish visual parity for every control in that group.

## One change from intent to proof

From `experiments/haus-metal`, use `./gallery.sh new 49-badge`. Edit the resulting
`gallery/features/49-badge/story.odin`. A story returns an `Example` with a group, title,
symbol, description and typed draw procedure. The folder prefix orders siblings within a group.
The shell builds sidebar rows and the AppKit menu from the same discovery result. No shared
route table needs editing. For a new product control, put its rendering in the feature until it
has a reusable contract, then put that contract in [Haus Kit](../../packages/haus-kit/ui). The gallery owns example state, inspector
compositions and layout regions in `gallery/catalog`.

Run `./gallery.sh drive Badge Active` to capture the generated sample. After replacing the
sample, use the new control names. Run `./gallery.sh verify` to navigate all discovered pages.
[The verification skill](../../.agents/skills/verify-haus-parity/SKILL.md)
maps user actions to checks. Use `./gallery.sh window-check` for menu, resize, first responder
and pointer routing. All three commands use an unshown window and a private pasteboard.
Inspect the PNGs and action log in the printed evidence directory. Verify visits every variant
in both themes and captures each page's opening state plus selected interactions. It also checks
the minimum 1080 × 700 layout with larger text. Starting each time from a clean variant, it
clicks each available example action or selects its menu items and checks the resulting
geometry, labels and hit targets. The action count includes repeats across variants. Focused
journeys separately check outcomes such as retaining both a reply and an attachment.
For a quick check use one or more group names, such as `./gallery.sh verify menus pickers`.
Only a successful full sweep publishes a new native check log for the catalog. A source change
invalidates it. Live VoiceOver speech, physical input methods, system menu presentation and
frame pacing need an attended Mac session.

## Compare with Haus

Run `./gallery.sh review` from `experiments/haus-metal` with the Haus development dependencies.
The [driver](../../apps/website/e2e/nova/gallery.spec.ts) starts a disposable test Server,
a hidden, unfocusable Electron window and an unshown Gallery. Only Electron uses the Server.
The printed `apps/nova/.build/parity/<run>/index.html` pairs the real crops at their layout
sizes. Open an image to see the original. The report lists unpaired pages from the current
Gallery registry. `result.json` records that list, measurements and timed Electron heights.
The driver decodes both sides and records source and artifact fingerprints. A failure leaves
the run failed or incomplete even when images exist. A successful review refreshes the source
catalog with the captured pairs. To reattach a specific run, pass
`./gallery.sh catalog --proof /absolute/path/to/result.json`. The catalog rejects stale sources,
altered captures and receipts from another checkout.

Use the corner table to compare effective radii and curves at the named controls. A CSS
capsule radius is bounded by half the smaller dimension. The separate contour table samples
the pixels of resting and hovered buttons and a switch along three angles. To inspect a
compact composer as it grows, use the [Nova replay](../../apps/nova/parity/README.md#composer-motion-and-recovery).

| Story | Compare |
| --- | --- |
| Sidebar → Workspace | Compare the height, gap and circular ends of Search and New. Try filtering and opening an item with Return in the local example. |
| Home composer | Check Device and repository hover insets, the open repository menu and keyboard focus on Cloud. Filter models to no results and check that the effort slider stays put. |
| AI chat | Click selectable text, open its context menu and enter the reaction picker. Compare the 4-point gap and 12-point viewport clearance. Escape unwinds one layer. |
| AI chat → Live · Message actions | Hover a bubble to copy, reply or react. Right-click for the full menu. Tab from Receive or Shift-Tab from the composer, then use ↑ or ↓, Control-Return and Escape. Open the picker during delivery, check focus and inspect `native/live-{hover,context,picker,stamp,reactions,reply,quoted}.png`. The messages are local fixtures. |
| AI chat → Live · Scrolling | At the bottom, Receive and Send slide the transcript up with the scrollbar thumb pinned. Check `native/live-{receive,send}-{0,30,75,180}.png`. While reading, Receive and Load earlier preserve position. Send returns immediately. The down arrow moves the thumb with the jump. Interrupt with the wheel. See Nova’s [history comparison](../../apps/nova/parity/README.md#history-and-typing) for actual delivery. |
| Emoji & reactions | Compare the AI chat stamp at 65, 338, 455 and 1250 ms, then the light outline. See `native/pile.png` and `native/pile-raised.png` for Gallery-only arrival order, overlap and hover. |
| Decisions and Inbox | Inspect inline choices, custom reply and the separate Inbox card. The Inbox capture uses a 1512 × 960 window to fit the full 680-point column with room for a scrollbar. The driver restores the original size for the next capture. |
| Workspace tabs | Inspect the portrait and close target within the active tab. |
| Task chat | Open and close the activity. Check the nested rows, intermediate frames, reversal and reduced motion. |
| Color picker | Inspect the popover at the swatch and its area, slider and editable hex value. |
| Text fields | Enter four characters in the eight-slot device login code and inspect the separator and focus. |
| Search & commands | Type Drive. The first match highlights while typing and Down keeps focus in the editor until Return. The first Escape clears the query in both apps. A second dismisses the Electron modal, while the embedded Gallery releases focus from its card. |
| Project autocomplete | For `project-filter`, type `absent` in the Project popover. Only New project remains. The first Escape clears the query and keeps search focused. The second closes it and focuses the trigger. Gallery starts with a local Project selected. Haus starts with an empty trigger. |
| Chat search | Type a query with no results, then press Clear search. Focus and the empty state return. Results are a local message set with a sender filter and preview. No live results or other filters. |
| Buttons → Copy | Copy the displayed URL twice, then disable the button. Live and Nova use the same `ui.copy_button` target and `KitCopyButton` face. Inspect `native/live-copy-{enter,exit}-{0…9}.png` at 30 fps and `nova-copied.png` from `chat.replies`. The icon softens and shrinks over 300 ms like HeroUI Pro. Reduce Motion skips the transition. A second copy renews the two-second confirmation. |
| Buttons, Selection and Icon buttons | The isolated [reference fixture](../../apps/website/e2e/nova/controls.tsx) uses installed HeroUI controls and the Haus theme for button, switch and Device card states. Compare the pressed width in the image independently of its hit area. These are separate from product captures. |

Usage & charts adds `usage-focus` and `usage-segment` for the range Segment. Sliders & steppers
adds `opacity-slider` for the Image opacity CellSlider (Home, then Right Arrow). In installed
HeroUI, Left from 30 days focuses 7 days while 30 stays selected. Focus does not wrap, and Space
or Return applies it. The gallery matches this with a typed `.Segment` accessibility radio role
that is independent of ordinary radios, which select immediately and wrap.

Icon buttons → Formatting toggles are explicitly `.Switch` on KitToggle. The Buttons → Split
example, with a Save target and a menu chevron, is local to the gallery and has no Haus caller.

The report covers these states only. `captured` means the checks ran and the images are ready
for [independent review](strata.md#reviewing-an-interaction). Inspect hover, pressed, focus,
dismissal and placement in context. Record differences including platform choices. A story
can work locally while the connected Nova feature is still missing.

## Boundaries

| Owner | Input | Output |
| --- | --- | --- |
| Feature folder | Immutable copy of state, layout regions | Component calls and local fixtures |
| UI kit | Typed roles, geometry and component values | Drawing commands and interaction targets |
| Shell | Discovered examples and actions | Next gallery state and a display list |
| Haus Kit Mac controls | Project and Machine choices, composer layout and pane limits | Native input and accessibility shared with Nova |
| AppKit host | Projected controls and gallery state | Focus destinations, action dispatch and story lifetime |
| Haus Kit Metal renderer | Static page texture, effect instances, time | A drawable or an offscreen texture |

The reducer owns page selection, variants, inspector values, theme and playback. A page change
resets its inspector and preserves theme, text size and pause. Editable strings, file names,
selection, focus, hover and pointer capture stay beside the input devices. A drop uses only
the file name. Switching examples clears local drafts and receipts. Buttons, rows and other
controls emit a role and the bounds they draw. Disabled controls emit a disabled description
that the accessibility tree exposes and input skips. Only the top modal accepts input.

The bridge borrows Swift-owned command storage during a call. Strings in the returned commands
must have static lifetime. The Odin declarations, C header and Swift interpretation share a
fixed-width ABI. Change all three together when adding an operation. The static page contains
AppKit text, SF Symbols and surfaces. The Metal pass draws that page, effects and interaction
feedback in one instanced submission. Static pages, paused playback and hidden windows suspend
the display link. A disclosure identifies its body bounds in both states. Metal clips the
previous page against the new one for the transition and releases it at rest. Hit testing and
focus rings follow the moving clip. Keep native text views outside the moving region. Changing state rebuilds the page texture. This trades cheap animation for
more work while dragging a control. Profile that cost before using the same strategy in a chat.

The [Mac control rules](strata.md#choosing-a-mac-control) apply to both executables.
Project and Device in Home composer use the same AppKit popup as Project in Select & menus
→ Inline. Haus draws the trigger. Review compares the Device options and initial selection
to Electron and pairs the focused Cloud trigger after selection. The open Device image is
an Electron reference only. In a live window use Space, Down and Escape. Check that choosing
a Project focuses the prompt and choosing a Device keeps focus on Device. Use Workspace
tabs → Split view or Browser for the divider. Check a pointer drag followed by an arrow
on the same focused control and try writing the value with an accessibility client.

## Reuse and references

Use the [Strata input contract](strata.md#native-controls-and-the-gallery) and the
[feature map](../../.agents/skills/verify-haus-parity/features/README.md).
The [theme generator](../../scripts/agent-html-tokens/generate-haus-kit.ts) reads the desktop CSS
cascade and Haus reaction catalog. Run `bun scripts/agent-html-tokens/generate-haus-kit.ts`
from the root to refresh both Kit languages. Check the generated diff and the light and dark
captures. Use the real Electron and Nova journeys to judge product behavior.

- [Diri's Mac host](https://github.com/cristicretu/diri/blob/main/diri-odin/src/platform_macos.m)
  handles marked text, drop events and native menus at the AppKit boundary. Haus uses
  [NSTextView](https://developer.apple.com/documentation/appkit/nstextview) for editing and selection
  and [NSView menus](https://developer.apple.com/documentation/appkit/nsview/menu%28for%3A%29)
  for standard contextual actions. The message menu and emoji grid share the window with
  the transcript. Return submits, Shift-Return inserts a newline and an active input
  method gets the keystroke first.
- [Alicorn's accessibility notes](https://github.com/Carnival-Science/Alicorn/blob/main/docs/guide.md#accessibility-status)
  informed stable identity and composite focus. In Haus, Tab enters a radio group or reaction grid
  once. Arrows move inside it. The [AppKit accessibility bridge](../../experiments/haus-metal/Sources/Gallery/accessibility.swift)
  retains actionable elements across redraws and rejects stale requests after a story change.
- [Ingot](https://github.com/nic-vdwalt/ingot) also separates Odin display commands and platform
  rendering. Keep snapshots and the live window on one renderer. Metal animates only active
  effects. The Mac's Increase Contrast and Reduce Motion preferences affect the gallery.

## Clay decision

Keep the custom five-region calculation. Run `comparison/run.sh` to reproduce. The script fetches
[Clay v0.14](https://github.com/nicbarker/clay/tree/v0.14) on first use, verifies the header
checksum, and links the same Odin geometry procedure used by the gallery into a C harness.
Clay uses nested grow/fixed containers, padding and gaps. Both return the rail, toolbar, preview,
inspector and variant strip. The harness compares all rectangle fields across 4,600 distinct
sizes before timing five passes of 50,000 layouts per implementation.

On the development Apple Silicon Mac the specialized formula took roughly 3–7 ns per layout and
Clay about 0.6–1.1 µs. Clay reserved about 5.85 MiB with its default arena settings. Both costs
are tiny relative to an 8.33 ms frame. These numbers include the harness and crossing into Odin.
They exclude text, input, painting and the GPU. The formula solves one specific layout while
Clay builds a general layout tree. The decisive factor is that the entire current geometry fits
in one small pure function. Revisit Clay when intrinsic sizing, wrapping or nested scroll areas
start spreading measurement logic across stories. Its
[Odin bindings](https://github.com/nicbarker/clay/tree/main/bindings/odin) can feed a custom renderer.

## What we took from Lauren Tan

Dune is internal to Grok Bot. This design draws on Tan’s
[Grok Bot presentation](https://www.youtube.com/watch?v=Cmoh-yR-usA),
[architecture talk](https://www.youtube.com/watch?v=O_zcc6Xl12g),
[public pstack skills](https://github.com/cursor/plugins/tree/main/pstack) and
[workshop transcript and slide analysis](https://tenten-skills-knowledge-base.vercel.app/en/docs/skills-atlas-lauren-tan-agent-trust).
The last source is a third-party reconstruction. The decisions below are specific to Haus.

- **Make the local edit sufficient.** Assume a contributor will copy the closest working file
  and edit as few files as possible. Dune groups feature entry points and discovers transcript
  cards. Here a story is the entry point. The generator, menu, sidebar and verification loop
  all use the same discovery path. A new page costs one folder.
- **Start with structure and compiler checks.** The kit has no app dependency. Each story compiles
  with just the kit and gallery collections before the assembly build receives the feature
  and registry collections. The compiler rejects a missing or mistyped story. [Strata lint](strata.md#checks-lint-and-review)
  catches relative imports that bypass the collection boundary and mismatched action values.
  Swift warnings fail the gallery build.
  No Electron-specific rules, global comment ban or new CI jobs are needed.
- **Give a value one writer.** Dune separates its durable client from the host. The gallery
  has no durable product data. Its reducer owns example state and only the host touches native
  input. The older lab uses HausTransport for chat reads. Nova reads and writes through its own
  client. Haus Server remains canonical.
- **Spend effort on observability before autonomy.** Tan’s
  [feature map discussion](https://prepublish.ai/youtube-transcript/EWSUvEyFwjc) explains why
  a working driver alone leaves agents guessing how to reach a feature. The scoped skill gives
  real journeys, expected results and failure cases. Use the CLI for deterministic work, then
  inspect pixels, interaction and product fit. A human reviewing a change can replay the same
  commands without reading a chat transcript.
- **Promote observed failures into tools.** The first sample collided with another Odin package.
  The generator now derives package names from folder names. Removing that sample showed why
  file modification times alone were insufficient. Doctor now compares filenames and content.
  The build emits an object file because repeated static archive builds accumulated old symbols.
- **Check the verifier too.** When editing the skill, try a fresh checkout, a successful journey
  and an intentionally impossible action. For example, `./gallery.sh drive Buttons Continue Enabled Done`
  must fail at Done. A useful evaluation asks an agent to diagnose a screenshot without naming
  the feature. Score correct navigation, reproducing the failure, comparing evidence and leaving
  no running instance. For repeated evaluations use separate worktrees and blinded prompts. No
  model evaluation, cloud provisioning or autonomous merging is part of this local experiment.

Tan’s [workflow interview](https://poteto.fyi/en/interviews/live-poteto-creator-of-pstack-on-shipping-1-000s-of-prs-a-month-at-space/)
also makes a useful distinction between operating a tool and deciding what deserves review.
Keep proofs in per-run directories, changes separable by intent, and review concentrated on
new capabilities, event ownership, boundary changes and visual judgment. Track repeated review
feedback by improving the command or interface that led to it.
