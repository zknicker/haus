# Gallery interactions · 2026-12-17 UTC

[Haus Gallery](../../../experiments/haus-metal/README.md) uses local fixtures.
Run `./gallery.sh dev --background` for a live preview.
The [catalog](../../../docs/internals/native-gallery.md#find-a-component) maps 102 product families
to 84 interaction groups and lists outstanding work. The scan resolved 4,298 static uses.
The [paired review](../../../docs/internals/native-gallery.md#compare-with-haus) includes actual
Haus screens and isolated HeroUI fixtures. Check its list of unpaired states. Captures include
intermediate and reduced motion frames. The catalog rejected an outdated fingerprint, a missing
pair and a truncated PNG in disposable copies.

The first sweep missed real problems. Message text stays selectable without a field ring.
Right-click, the reaction grid and Escape keep menu focus in order. The Device and repository
pickers keep their 3.75-point icon insets. The color editor stays at its swatch. Inbox and
chat Decisions have distinct layouts. A tab owns its portrait and close target. Task activity
reveals its nested rows in both directions and skips the transition for reduced motion.

Independent review reproduced a click reaching an exiting panel, Command-K focusing behind
a picker, a reload losing the Sheet example and an early click on a hidden disclosure row.
The host now checks the actual hit view, dismisses the old picker before search, restores
selection from the whole scene and limits input to revealed rows. We also corrected the
reaction picker’s viewport clearance to 12 points with a 4-point trigger gap. The Kit check
covers 365 and 366 points of room and the shorter centered case. The paired button check
compares the rendered width during a press separately from the stable hit area. The primary button
measured 76 points on hover in both clients and 74 in Electron versus 73 in Gallery on press.

Kit uses the Haus squircle for ordinary buttons, including hover, press and keyboard focus.
The 10.8-point primary button measured 10.87 at rest and 10.78 on hover from rendered pixels.
The 8.1-point switch measured 8.26. Keep message bubbles, the compact prompt, Attach, Send,
sidebar Search and New round. Search and New are 30 points high with a 7.5-point gap.
The Gallery New menu uses local examples. Nova connects New task to Home. Creating a
Captain or Project from this menu still needs a connected journey.

Native text, search fields and SF Symbols differ from the web controls. The reaction
examples have different available space and open on opposite sides.
When neither side can fit the full grid, Kit reduces row spacing to keep the choices visible.
Check physical input methods, VoiceOver speech, system menus, multiple displays and frame
pacing with someone at the Mac.
