---
summary: The desktop window's one layout — the window band, the icon rail, and one card holding the sidebar and content.
read_when:
  - changing the desktop window layout, the window band, its tab rows, workspace tab styling, traffic-light placement, or the sidebar toggle
  - changing the icon rail's place in the window or where Settings sits on desktop
  - changing where a page's controls or breadcrumb sit on desktop
---

# Desktop Window Layout

The desktop window has one layout. A full-width grey band runs across its top: the traffic lights
over a segment as wide as the icon rail and the sidebar, then — starting at the content's edge — the tab rows (ADR 0039). With one pane
one row holds every tab; with two, each pane's row spans exactly its pane, so the right row starts
over the pane divider (see [Desktop tabs → One pane or two](browser-tabs.md#one-pane-or-two)).

The band is a thin 36px bar, like OpenBot's title bar: 28px pill tabs with 4px above and below,
and every band control (Back, Forward, New tab, a page's controls, the panel toggle) a 28px small
icon button. The traffic lights sit centered on it (`trafficLightPosition` `{ x: 16, y: 12 }` in
`electron/main.cjs`; a change there needs an App restart to show).

Under the band, the icon rail (see [Capy shell](capy-shell.md)) sits on the same grey canvas, the
window's one chrome step. Right of it, one rounded, bordered card, inset 3px from the window edges,
holds the sidebar and the content on one ground, split by a faint divider. In-app browser pages clip
to the card's corner. The chat composer sits close to the window's bottom and sides.

The band is the window's one row of chrome. The window's Back and Forward sit right of the traffic
lights; they act on the focused pane. The sidebar toggle (View > Show/Hide Sidebar, ⌃⌘S) ends the
segment, just short of the sidebar's edge, and keeps that spot whether the sidebar is shown or
hidden: it only opens and closes the sidebar, and nothing else on the band moves. The rail stays
when the sidebar is hidden. The title bar is window chrome only: the tab rows end with the chat's
or Task's agent panel toggle, which holds the row's end whether the panel is open or closed; the
panel carries none of its own. A page's own views and controls (Issues' view tabs and New issue, a
Task's status, Follow and menu, Drive's search and view) sit in its page header row at the top of
its content, the sidebar header row's height so the two share a midline. The tab names the page,
so the web's breadcrumb is dropped, except a trail a page climbs its own hierarchy with (Drive's
folders), which always leads that row from the section down: "Drive" at the root, "Drive ›
Captains › Tiny" deeper. A page with nothing for the row, and every chat, runs from the
card's top.

Under the Halloween color theme the band's lead segment carries a moonlit sky: a dim moon
just left of Back and Forward, veiled by clouds that drift a few px a minute, on an indigo night that
is calm behind the traffic lights and fades out above the sidebar; the web paints it behind the
sidebar's titlebar strip. It is a WebGL canvas mounted only under Halloween, with no pointer events
and no drag box (`features/shell/halloween-sky.tsx`); it pauses while the window is unfocused,
hidden, or the sky is off screen, and holds one still frame under reduced motion.

Under the Christmas themes the whole band, from the window's left edge through the tab rows, wears
a snowy roofline: a painted snow strip along the top edge (the Snow preference), big C9 bulbs
hanging under it from the lead's end on, leaving room for every tab, a holly sprig at the lead's
end and at the right edge, and a light flurry falling behind it all. The snow drapes in front of
the tabs, so they tuck under the eave; the bulbs and flurries sit behind every band control. The
web runs it along the top of the sidebar, behind its titlebar strip. It takes no pointer events and adds no drag box
(`features/shell/theme-roofline/`), and follows the sky's rules: it pauses while the window is
unfocused, hidden, or off screen, dims with the sidebar when the window loses focus, and holds one
still frame under reduced motion. Each window's first roofline, and the first after a Christmas
theme is switched on, opens with the snow already falling and the bulbs dark, then lights them left
to right with a short warm flicker (`lights-on.ts`, all lit by 1.5s at display rate); it waits for
the window's first focus, and reduced motion paints them already lit.

The macOS Dock icon follows the theme while the App runs: `desktop:dock:set-app-icon` (`ghost`,
`pumpkin`, or `santa`, `electron/dock-app-icon.cjs`) swaps in the compiled pumpkin tile for
Halloween or the nightcap ghost's tile for either Christmas theme, and `ghost` restores the bundle
icon (`app.dock.setIcon(null)`; the compiled dev icon in development). The closed App's Finder icon
stays the ghost.

Settings is not in the band: its gear sits at the foot of the rail, above your account, its tooltip
naming ⌘,. The macOS App menu's Haus › Settings… (⌘,) opens it too, including while a browser page
has focus.

There is no window layout setting. The retired Canvas layout and its Settings > Preferences row are
gone, and a stored choice from them is ignored.

The web has no window band: the rail runs the window's full height, beside a sidebar and a single
content column.

Architecture: [Haus App → Window Layout](../internals/app.md#window-layout).
