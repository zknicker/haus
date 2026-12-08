---
summary: The visual sandbox CSP allows exactly four pinned jsdelivr files (D3, topojson-client, and two atlases) so agents can draw real maps. Every addition is an exact version and exact path, never an origin.
read_when:
  - changing the visual sandbox CSP, its CDN allowlist, or connect-src
  - adding a library or data file the visual fence may load
  - changing what the visuals skill teaches about maps or geography
status: accepted
---

# ADR 0032: The Visual Sandbox Allows Pinned Map Resources

## Context

A choropleth needs real coastlines. Hand-drawn outlines come out as recognizable but wrong
cartoons, because the geometry is data the model does not have. The fence body is
attacker-controlled, so any outbound channel is a risk. The sandbox itself is an opaque origin
loaded through `srcDoc`, never `allow-same-origin`.

## Decision

- `script-src` allows `d3@7.9.0/dist/d3.min.js` and
  `topojson-client@3.1.0/dist/topojson-client.min.js` on jsdelivr, each narrowed to the file.
- `connect-src` allows only `us-atlas@3.0.1/states-10m.json` and
  `world-atlas@2.0.2/countries-110m.json`.
- **Files, never origins.** `connect-src` is the fence's only outbound channel. A path pin bounds
  which server and file a fetch reaches. A malicious body can still append bytes to the query
  string, which land in jsdelivr's logs that an attacker cannot read. That residual is the price of
  maps.
- The constants live beside the visual renderer in `apps/website/src/features/chats/visual-card.tsx`
  and in `VisualSandboxDocument` on iOS. Both test suites pin the assembled policy string and
  assert no other origin and no wildcard.
- **Adding a resource** takes an exact version, an exact path, a test pin on both platforms, and
  an update to this ADR. A version bump updates the CSP, the skill guidance, and the tests
  together.

## Consequences

- Agents can draw US-state and world choropleths that are geographically true.
- Offline or CDN-blocked clients render the visual without its map.
- Maps arrive after the first size report. The frame's `ResizeObserver` re-reports the taller body.
