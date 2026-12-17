---
name: verify-haus-gallery
description: Build, drive, and inspect Haus Gallery on a Metal-capable Mac. Use for native components, input, visual changes, the renderer and gallery build issues.
---

# Verify Haus Gallery

## Launch

From the checkout root run `cd experiments/haus-metal`. Use macOS 26+ with Xcode, its Metal
toolchain and Odin. `./gallery.sh build` compiles the stories and runs Odin tests before signing
the app. A successful build leaves `.build/Haus Gallery.app`. `./gallery.sh open` builds and
launches a visible window on AI chat. Use this only when someone asks to see the app.
No Server, account or ports are used. Run `bun scripts/agent-html-tokens/generate-haus-kit.ts --check`
from the checkout root after changing the theme or reaction catalog.

## Doctor

Run `./gallery.sh doctor`. Look for Ready, a matching source fingerprint and a valid signature.
If it fails, rebuild or fix the reported toolchain. Doctor checks the binary and sources.
A successful GPU capture proves runtime readiness.

## Drive

Use the [feature map](features/README.md). `./gallery.sh drive` prints the available controls.
Quote labels with spaces. A page wins over an identically named control, then a control
over a variant. Use `page:Drive`, `control:Reply` and `variant:Reply` to disambiguate.
Use `Intensity=28` for a slider, `'Model=>GPT-5.6 Sol'` for a menu and `'@type=Hello'` after
focusing a field. Keys go to the current first responder. Use `@tab`, `@back` (Shift-Tab),
`@escape`, `@enter`, `@newline` (Shift-Return), `@up`, `@down`, `@left`, `@right`, `@space`, `@1` or `@2`.

Run `./gallery.sh verify` for the whole catalog. It visits every page and variant in both themes
and checks layouts, pointer input, keyboard, native editing, menu actions and accessibility.
Run `./gallery.sh window-check` for resize, first responder and app menu changes. All proofs
use an unshown AppKit window with WindowServer and a private clipboard.

## Evidence

Drive and verify print an isolated directory in `.build`. Inspect actions.log and the images
from before and after the action. Commands return nonzero for missing controls or failed checks.
Verify captures page defaults and selected interactions with Metal at a fixed time. Drive
records every step. Inspect both themes for changed controls and name the visible result.
Menu checks construct and dispatch the AppKit items. A visible popover, VoiceOver output,
physical input methods and live motion require a separate attended check. Use Nova’s
offscreen comparisons for the actual client. Gallery fixtures carry no Server parity credit.

## Cleanup

Each proof process exits on its own. Leave a requested interactive preview open.
Evidence persists. Build once per worktree before running concurrent drives. Each checkout owns
its registry and bundle. The regular window saves its frame, proof runs use no saved frame.
The executable helper is `./gallery.sh`. Keep the feature map current with the user-facing paths.
