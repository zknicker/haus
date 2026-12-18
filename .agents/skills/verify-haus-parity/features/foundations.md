# Foundations

## Sub-features

Semantic colors, system typography, material finishes, focus and appearance.

## How to get to it (user POV)

Select Color, Typography, Spacing & shape or Materials. The top-right controls pause, reset and toggle theme.
The Gallery menu also changes theme and resets controls.

## Driving it with gallery.sh

- `./gallery.sh drive Color Warning 'Change theme'` keeps Warning selected on a light surface.
- `./gallery.sh drive Typography Mono 'High contrast'` shows a muted monospaced sample.
- `./gallery.sh drive Materials @right @back @enter` selects Chrome and returns to its selected tile.
- `./gallery.sh window-check` exercises menu selection, resize and first responder in an unshown window.

## Gotchas

Static pages do not schedule animation frames. The focus ring appears after keyboard navigation.
