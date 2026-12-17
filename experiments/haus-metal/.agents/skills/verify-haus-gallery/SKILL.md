---
name: verify-haus-gallery
description: Build, drive, and inspect Haus Gallery on a Metal-capable Mac. Use for native components, input, visual changes, the renderer and gallery build issues.
---

# Verify Haus Gallery

## Launch

From the checkout root run `cd experiments/haus-metal`. Use macOS 26+ with Xcode, its Metal
toolchain and Odin. `./gallery.sh build` compiles the stories and runs Odin tests before signing
the app. A successful build leaves `.build/Haus Gallery.app`. `./gallery.sh open` builds and
launches it. The Presence page opens with a blue orb. No Server, account or ports are used.

## Doctor

Run `./gallery.sh doctor`. Look for Ready, a matching source fingerprint and a valid signature.
If it fails, rebuild or fix the reported toolchain. Doctor checks the binary and sources.
A successful GPU capture proves runtime readiness.

## Drive

Use the [feature map](features/README.md). `./gallery.sh drive` prints the available controls.
A list of quoted labels drives the same view's mouse handlers through AppKit events. Use
`Intensity=28` for a slider. Keyboard steps include `@tab`, `@back`, `@escape`, `@enter`,
`@left`, `@right` and `@space`. Use `./gallery.sh verify` for the whole catalog. It exercises
every page and variant, the inspector, keyboard and pointer handling, both themes and resizing.
For changes involving window lifecycle or menus, run `./gallery.sh window-check` on a Mac
with WindowServer. This opens and closes a real window. It measures no display rate.

## Evidence

Drive and verify print an isolated directory in `.build`. Inspect actions.log and the images
from before and after the action. Commands return nonzero for missing controls or failed checks.
The captures render Metal at a fixed time. Inspect live animation separately with the app open.
For a visual change, name the page, theme, before/after controls and the observed pixels.
A passing process alone cannot establish visual quality or VoiceOver behavior.

## Cleanup

Each proof process exits on its own. Close only an interactive window you opened with Command-Q.
Evidence persists. Build once per worktree before running concurrent drives. Each checkout owns
its registry and bundle. The regular window saves its frame, proof runs use no saved frame.
The executable helper is `./gallery.sh`. Keep the feature map current with the user-facing paths.
