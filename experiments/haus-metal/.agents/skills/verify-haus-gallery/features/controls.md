# Controls

## Sub-features

Button receipts, enabled state, switch, checkbox, radio choice and task progress.

## How to get to it (user POV)

Open Buttons, Selection or Progress in the sidebar or Gallery menu. Click the center control,
a variant tile or the inspector. The inspector repeats variant choices on some pages.

## Driving it with gallery.sh

- `./gallery.sh drive Buttons Continue Enabled` shows Done and then a disabled button.
  Adding Done as a fourth action must fail because the disabled button has no hit target.
- `./gallery.sh drive Selection Checkbox 'Agent notifications'` clears the box and its inspector switch.
- `./gallery.sh drive Progress Completion=45 Waiting` shows an amber bar at 45%.

## Gotchas

Labels with two targets resolve to the first. Arrow keys with no focus use the variant tiles.
Complete always fills the progress bar. Reset restores defaults without changing theme.
