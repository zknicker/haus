---
summary: Agent charts are hand-drawn inline SVG from a scale recipe, with no charting library and Claude's dataviz palette.
read_when:
  - changing what the visuals skill teaches about charts or fragments
  - changing the chart palette or the `--chart-1..5` tokens
  - adding or editing a chart fragment or its lint rules
status: accepted
---

# ADR 0033: Agent Charts Are Hand-Drawn SVG

## Context

The first chart fragments were fixed-coordinate drawings, and models copied the pixels: a slot
built for twelve bars came back with four thin ones. Switching to Chart.js fixed geometry but
leaked library defaults (a black tooltip, and hover colors that turned black because its color
parser cannot read oklch), blocked streaming because charts became JavaScript, needed a CDN pin
mirrored on iOS, and forced a second dialect for pages, which have no network.

## Decision

- **Charts are inline SVG and HTML the agent assembles.** No charting library. Chart.js is out of
  the CSP on web and iOS; `script-src` names only the two map libraries of
  [ADR 0032](0032-visual-sandbox-allows-pinned-map-resources.md).
- **The skill teaches a scale recipe, not a drawing.** The agent computes a domain, maps it onto a
  plot rectangle, and emits marks from that mapping. Fragments are worked examples with the
  derivation visible, so copying them is safe.
- **A chart reads as a static image.** The marks that matter carry direct labels. A hover script is
  optional. Columns take 55 to 65 percent of their slot. Column charts use a fixed tick gutter
  beside a fluid plot so they keep 12px text on a phone. Other chart types keep the 736 viewBox.
- **One y-axis per chart.** Two units mean two stacked panels. A second axis is drawn only when the
  user asks for bars and a line on one plot, and then both axes start at zero.
- **Palette.** `--chart-1..4` are Claude's dataviz categorical slots in fixed order (blue, orange,
  aqua, yellow), validated against `--surface` in both schemes for color vision deficiency.
  `--chart-5` is the zinc neutral for baselines. Red is for status only, never a series.
- A many-faceted question answered in chat is one composed report visual. The reply adds only the
  takeaway.

## Consequences

- One dialect covers visuals and pages, and charts stream as markup parses.
- Correctness lives in guidance, so the visuals lint tests check SVG anatomy (role, title, scale
  derivation, published tokens) and the visuals lab battery gates regressions across models.
- Stored visuals that loaded Chart.js now fail the CSP and show their canvas fallback sentence.
  They are not migrated.
