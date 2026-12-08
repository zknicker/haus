---
summary: Settings > Appearance as a person sees it. Mode, Text size, the Theme gallery with plain, open-license, seasonal, and custom themes, each theme's Home background, the Christmas roofline's Snow, and how to add a theme. Every choice is per device.
read_when:
  - changing Settings > Appearance, the Mode tiles, Text size, the Theme gallery, custom themes, the Background section, or the Snow row, or their Cmd+K commands
  - changing a Home background pattern, effect, slider, upload, or a preset's default background
  - adding or changing a color theme, a seasonal scene, or a theme preview
---

# Appearance

Settings > Appearance holds how Haus looks on this device. Every choice applies at once, stays on
this device (never synced to the Server), follows into other open windows, and is applied before
the first render, so a reload never flashes the default palette. Cmd+K offers the same choices
under Appearance. The design contract is
[.design/guidelines.md → Color themes](../../.design/guidelines.md#color-themes).

## Mode and text size

- **Mode**: System, Light, or Dark, as preview tiles drawn in the active theme.
- **Text size**: Small, Default, Large, or Larger. Chrome text and reading text scale together;
  layout and spacing stay put (`apps/website/src/lib/text-size.ts`).

## Themes

The gallery shows each theme as a miniature window drawn from its real tokens.

- **Haus** is the plain app. **OLED** puts Haus on true black, and **Charcoal** on a soft charcoal
  dark. Both keep Haus light.
- **Open-license palettes**, each with light and dark: Catppuccin, Gruvbox, Everforest, Nord,
  One, and Mauve.
- **Seasonal themes.** Halloween (dark only) swaps in a pumpkin accent, a moonlit sky in the
  sidebar, a haunted-house greeting in the Inbox, and a pumpkin costume for the mascot. Christmas
  Eve (dark only) and Christmas Morning (light only) hang a snowy roofline of lights along the
  window top, greet you as an innkeeper by the fire, and put the ghost in a Santa nightcap. Once a
  day under a Christmas theme, Santa's sleigh flies across the Inbox, never under Reduce Motion.
  The **Snow** row picks Puffy, Soft, or Icicles while a Christmas theme is on.
- A theme that pins a mode puts Haus in that mode everywhere and disables the Mode tiles. The
  saved Mode comes back when you switch away.
- A seasonal theme also swaps the app icon in the browser tab and the desktop Dock.
- **Create theme** copies the current theme's accent, background, and foreground for both modes
  into a custom theme. A custom theme edits those three per mode and offers **Advanced colors**
  for the rest. An empty advanced color falls back to the derived value.

Agent visuals in chat follow the web App's mode and theme. The iPhone app uses the Haus theme.

### Add a theme

Each preset is one definition in `apps/website/src/lib/color-themes.ts` plus its token CSS under
`apps/website/src/styles/themes/`. Every surface reads the definition, never the theme's id. A
`haus` ground layers overrides over the default ladder. A `palette` ground sets base colors and
`palette-ground.css` derives the rest, the way HeroUI derives hover fills. Custom themes are
palette themes (`apps/website/src/lib/custom-themes.ts`).

## Home backgrounds

Every theme carries a Home background, shown behind Home's composer in the
[App shell](app-shell.md). The Background section edits the selected theme's:

- **Source**: None, a built-in pattern (Dot grid, Contours, Aurora, Horizon, Ghosts), or an
  uploaded **Image**. Patterns draw from the live tokens, so they recolor with every theme.
- **Effect**: None, Dither, Grain, or Vignette.
- **Sliders**: Brightness, Blur, Image opacity, Bottom fade, Overlay opacity, and Input opacity.
  A drag previews live and saves on release. **Reset to defaults** keeps the source.

Haus, OLED, and Charcoal default to a plain Home. The other presets each bring a pattern
(`background` in `color-themes.ts`). Changing a preset's background saves a per-device override
and never forks a custom theme.

Uploads accept the types and size in `apps/website/src/lib/background-images.ts` and stay in this
browser's IndexedDB. A refused file leaves the background unchanged with an inline message. A
missing upload draws nothing and the Image row says "Missing on this device". Under Reduce Motion
an animated image shows its first frame.
