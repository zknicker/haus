# Haus native experiments

Start with the root instructions. This directory builds two independent Mac apps.

- Use [develop-haus-kit](../../.agents/skills/develop-haus-kit/SKILL.md) for controls and stories.
  Gallery work starts in `gallery/features/<order>-<name>/story.odin`. Run
  `./gallery.sh new 49-badge` for a new example. Use the order and slug you need.
  The build discovers stories. Each folder owns its variants, fixtures and composition.
- Reusable controls and layout live in `../../packages/haus-kit/ui`. Feed them values. Emit a target
  with the same box as its visual. The catalog in `gallery/catalog` owns demo state and layout.
  The reducer in `gallery/shell/state.odin` owns changes.
  Controls with the same action need distinct names or values. Text crossing the bridge
  must live through rendering. Use static strings.
- `Sources/Gallery` owns the Mac window, events and accessibility. Haus Kit
  owns rasterization and GPU submission.
  `gallery/bridge.h` describes the borrowing boundary. Metal code lives in `../../packages/haus-kit/kit.metal`.
- The older conversation experiment uses `engine`, `Sources/Lab`, `surface.metal` and `./build.sh`.
  Only that app has Server access. No network or credentials are needed for the gallery.
- Read [the architecture and decisions](../../docs/internals/native-gallery.md) when moving boundaries.
  Use [verify-haus-parity](../../.agents/skills/verify-haus-parity/SKILL.md) for proof.
  Run `./gallery.sh verify` after changes and inspect the relevant PNGs.
  For appearance or interaction changes run `./gallery.sh review` and inspect both sides
  per [Strata](../../docs/internals/strata.md#reviewing-an-interaction).
  For window changes also run `./gallery.sh window-check`.
