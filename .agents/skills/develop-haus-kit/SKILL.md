---
name: develop-haus-kit
description: Build or fix shared Haus Kit controls, Odin layout, Metal rendering, AppKit input, accessibility, motion and Haus Gallery stories. Includes a Nova request about a shared control. Skip app-only state, Electron UI, reviews and verification-only requests.
---

# Develop Haus Kit

Read [Strata’s component contract](../../../docs/internals/strata.md#feature-and-component-shape).
From `experiments/haus-metal`, run `./gallery.sh catalog` to locate the reference,
native story, actual usage and known gaps. Inspect the affected Nova caller too.

Keep shared behavior in `packages/haus-kit`. Follow the same control through drawing,
hit testing, focus and accessibility. Preserve native editing and menu behavior.
Use [Gallery’s story workflow](../../../docs/internals/native-gallery.md#one-change-from-intent-to-proof)
for local examples. A fixture belongs to Gallery. Use [develop-nova](../develop-nova/SKILL.md)
when the change also affects Nova’s feature state or integration.

Use [verify-haus-parity](../verify-haus-parity/SKILL.md) for the affected surfaces.
Give a fresh reviewer [review-strata](../review-strata/SKILL.md) before publishing.
