---
name: verify-haus-parity
description: Verify Haus Nova behavior, shared Kit controls or Haus Gallery states after native changes or on request. Compare against existing Haus references, inspect captures and report gaps. Skip Electron-only work, general questions and unrelated testing.
---

# Verify Haus parity

Use the smallest applicable proof from [Testing](../../../docs/operations/testing.md#change-routing).
Run checks offscreen. Foreground checks require explicit permission to take focus.
Use the isolated fixtures for writes. Keep a requested preview separate from proof.
For verification alone, report gaps and stop. For a change, the lead records differences
and their disposition in the Nova sprint plan.

## Nova and shared controls

From the repo root run `apps/nova/nova.sh check`. Choose affected journeys from the
[inventory](../../../apps/nova/parity/inventory.json). Run each candidate separately with
`apps/nova/nova.sh compare <journey>`. Check the [driver requirements](../../../apps/nova/parity/README.md)
first. Leave uncovered or foreground-only journeys pending when unavailable.

Inspect both captures and `result.json`. Record the journey, revision, dirty flag,
visible outcome and remaining differences. A dirty run describes only that local build.
A shared component also needs the Gallery checks below.

## Gallery and shared controls

From the checkout root run `cd experiments/haus-metal`. Use macOS 26+ with Xcode, its Metal
toolchain and Odin. `./gallery.sh build` runs Odin tests and signs the app. The standalone
Gallery needs no Server. Use the [live preview](../../../docs/internals/native-gallery.md#live-preview)
only when someone asks to see the app. After a theme or reaction catalog change, run
`bun scripts/agent-html-tokens/generate-haus-kit.ts --check` from the checkout root.

### Doctor

Run `./gallery.sh doctor`. Look for Ready, a matching source fingerprint and a valid signature.
If it fails, rebuild or fix the reported toolchain. Doctor checks the binary and sources.
A successful GPU capture proves runtime readiness.

### Drive

Use the [feature map](features/README.md). `./gallery.sh drive` prints the available controls.
Quote labels with spaces. A page wins over an identically named control, then a control
over a variant. Use `page:Drive`, `control:Reply` and `variant:Reply` to disambiguate.
Use `Intensity=28` for a slider, `'Model=>GPT-5.6 Sol'` for a menu and `'@type=Hello'` after
focusing a field. Keys go to the current first responder. Use `@tab`, `@back` (Shift-Tab),
`@escape`, `@enter`, `@newline` (Shift-Return), `@context` (Control-Return), `@up`, `@down`, `@left`, `@right`, `@space`, `@1` or `@2`.

Use `./gallery.sh catalog` to find a Haus component's source references, native page, named
check and remaining differences. Run the suggested group with `./gallery.sh verify pickers`
or pass several group names. Only a full sweep updates the catalog’s native proof.
Run `./gallery.sh verify` for the whole catalog. It visits every page and variant in both themes
and checks layouts, pointer input, keyboard, native editing, menu actions and accessibility.
Run `./gallery.sh window-check` for resize, first responder and app menu changes. All proofs
use an unshown AppKit window with WindowServer and a private clipboard.

### Paired review

For visual or interaction changes in Kit or Gallery, run `./gallery.sh review`. It uses the Haus
E2E dependencies to start an isolated Server and a hidden Electron client to collect the
[reference states](../../../docs/internals/native-gallery.md#compare-with-haus), then
drives Gallery. Follow the printed `index.html` path. Inspect the paired crops and intermediate
motion frames at layout size and open the originals when a detail is unclear. Verify the
specific target, padding, visible focus, dismissal and interrupted state. A green command
with `status: captured` still needs review.

### Evidence

Drive and verify print an isolated directory in `.build`. Inspect actions.log and the images
from before and after the action. Commands return nonzero for missing controls or failed checks.
Verify captures page defaults and selected interactions with Metal at a fixed time. Drive
records every step. Inspect both themes for changed controls and name the visible result.
Standard menu checks dispatch the AppKit items. Gallery popovers appear in captures. System menus, VoiceOver output,
physical input methods and live motion require a separate attended check. Use Nova’s
offscreen comparisons for the actual client. Gallery fixtures carry no Server parity credit.

### Cleanup

Each proof process exits on its own. Leave a requested interactive preview open.
Evidence persists. Build once per worktree before running concurrent drives. Each checkout owns
its registry and bundle. The regular window saves its frame, proof runs use no saved frame.
