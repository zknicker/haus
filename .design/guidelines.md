# Haus design

Taste, reasons and traps. Values live in `apps/website/src/styles/default-theme.css` and
`product-tokens.css`, component looks live in the components, and HeroUI documents its own parts.
Read those for numbers. The repo owns this design system; the saved copy in HeroUI Pro is stale.

## Where a customization goes

Use HeroUI stock, through its props and compound parts. When that is not enough, take the first rung
that works:

1. **A token.** A value that looks wrong in one place is usually wrong everywhere.
2. **A BEM override** in the theme's `@layer components`: one property, with its reason.
3. **A structural component** that gives the rule a class. `Toolbar`, `ButtonGroup`, `InputGroup` and
   `Fieldset` say "these controls are a set", and `Toolbar` adds arrow keys too.
4. **A call-site class,** for a true one-off.

Never add a per-region `--spacing` or `--radius` scope, put overrides in feature CSS, or cancel a
component's padding or gap. A mismatch you are about to fix with CSS is often a component you have
not looked up yet.

- Never put a themed value in bare `:root`. It also matches `<html data-theme="dark">`.
- Themes key on attributes. Never compare theme ids in code.
- The agent-visual token names are a contract with stored visuals. Renaming one breaks old messages.

## Colour and depth

- Blue is for actions and links. Selection, on-switches and focus are neutral ink. Never tint a
  selected row or card blue.
- Status colours mean status. Warning is for real caution, never emphasis.
- Chrome sits one step behind content, never at the same value.
- A resting surface has an edge, not a blur. Dark gets it from the value step. Light draws a 0.5px
  low-alpha black hairline, the same one its dividers use. If separation is weak, raise contrast or
  draw a line; do not add a shadow. Floating layers do keep real shadows.
- Avoid cards inside cards. Inline visuals get no card or border: the conversation holds them.
- Never put a masked backdrop blur inside a rounded clip, or a floating control in one. Chromium drops
  the mask and leaves a hard edge.
- Dark `--overlay` sits a step above `--surface`, or a menu melts into the card under it. Dialogs and
  sheets stay on `--surface`, because the backdrop already parts them.

## Shape

- Every radius derives from `--radius`. Match the component's tier; do not pick a step by eye.
- HeroUI pairs each box size with a radius. If you force a box, derive its radius too
  (`identityMarkRadius`). This caused every radius bug so far.
- Badges and radios are pinned round because round carries meaning. Checkboxes follow the scale.
- One-line fields are capsules and everyday buttons are rounded squares. `data-shape="round"` is only
  for a standalone round action.
- Menus, selects and pickers are crisper than cards: rows take `--menu-row-radius` and the shell
  `--menu-radius`, which keeps them concentric. A menu's search is a flat row across its top with a
  hairline under it, never a capsule inside the menu.

## Type and copy

- Chrome is 13px (`sm`), reading text is 14px (`base`), and 12px (`xs`) is for chips, badges,
  timestamps and trace evidence, never prose. No literal font sizes.
- Headings in messages and Issues are the text's own size in semibold, set apart by the space above
  them. Only h1 and h2 go one step up, to `lg`.
- Sentence case everywhere, except the turn trace's uppercase micro labels.
- Empty states carry no instructions. Resting sidebar rows show no timestamps.
- Show a Task's title, never its short id.
- Say a thing once. No badge, icon or caption that repeats its neighbour.

## Focus, pointer and selection

- A tab stop is earned by interaction. Native controls, ARIA widgets and React Aria roots have one;
  scroll regions, landmarks and wrappers do not. Strip a dependency's stray `tabIndex` in our adapter
  (`message-scroller.tsx`, `use-unfocusable-app-main.ts`), never at call sites.
- Focus styles are one rule set at the end of `default-theme.css`. Join it; never add a per-component
  ring or hide one. Rings use `:focus-visible`. Dialogs and other containers never ring.
- A box that clips a row of controls wears `focus-room`, or it cuts their rings.
- The cursor is an arrow everywhere, as in a native app.
- Chrome text cannot be selected. A content region opts in once, at its root, with
  `data-selectable-text`.
- Only interactive things react to hover.

## Loading and layout

- A query that has not resolved is not empty. Show a neutral region, keep cached data up during a
  refresh, and use no skeletons for fast reads.
- `LoadingMark` is the one spinner.
- Pages share one measure, and Settings has one narrower measure. Per-page widths made pages jump.

## Controls and menus

- Header controls are ghost buttons. Work's **+** is the only primary one: as a secondary button it
  disappeared.
- View controls sit on the right, combined in one menu. As tabs beside the breadcrumb they look like
  destinations.
- Icons keep one size and colour in a toolbar, whether or not they carry a count. In Drive, uploading
  belongs in **+**; a second Upload menu duplicated it.
- A command menu gives every row a leading icon or avatar. Checks and submenu arrows go on the right.
  Mixed rows stagger the labels. A plain list of values can be text only.
- Destructive buttons are `danger-soft`. Filled danger is only for an alert dialog's confirm.
- One `TooltipGroup` covers one cluster of neighbouring icons, never two places, or the tooltip flies
  across the window.
- A profile cell row is static. Only its trailing control hovers, presses and opens.
- Hover cards are previews: always dark, opened after a rest, with no links or actions.

## Settings

- One control per row: Switch for a boolean, Select for three or more choices.
- Titles are one to four plain words. In a card, every row has a description or none does.
- A description says what the setting does and never changes with its value.
- Show exceptions, not health. Steps go in the dialog the row opens, never on the page.
- No text under the page title; use an info tooltip.
- Lists you edit are `ItemCard` rows, used stock. A local row kit drifted and was removed. Tables are
  read-only, except Models.
- Add with one icon-only **+** (`AddButton`) beside the thing it adds to. The place says what it adds,
  and worded buttons down a page are noise. If it is unclear what a **+** adds, move it; do not label
  it. An empty state keeps its words.
- A page about one record (a member, Project, Device or connection) opens with `RecordHeader`. Never
  build one by hand.
- Device: keep the unlocked-screen requirement in the Computer use description, keep setup beside
  System Settings on the chosen Mac, and keep Captain sharing apart from screen control.
- Captain colour: the row label is static, and the existing portrait is the preview.

## Chat

- Rows have no hover wash. Only Agents show an avatar, with no presence dot.
- In its own chat a Task's Agent writes plain prose. People and Captains get bubbles.
- What two Captains say to each other is one row holding both sides, and a new one starts once you or
  the chat's Captain speaks in between. A card for each message, or a bubble for each, was rejected:
  it showed one side and pushed your own conversation apart.
- An Agent's own claims stay hidden unless the reader turns on **Show claims in chat**.
- A Decision reply never gets a green check: beside clipped text, "please revise" looks approved.
  Show the full reply in its author's message.
- Subtasks are one quiet branching list under the message that started them, counted once.
- In the Inbox, an Issue takes one line naming the Captain, the action and the Issue. A longer summary
  competed with Decisions.

## Charts and trace

- Charts are hand-drawn SVG. Series use `chart-1` to `chart-4` and never cycle; `chart-5` is neutral.
  Two units mean two panels, not two axes.
- Retune trace colours in light and dark together and rerun the `dataviz` palette validator. Seven
  hues cannot all separate, so icons and labels carry identity.
- Summary activity uses broad verbs and the turn trace shows real tools. Keep them different.

## Desktop window

One page, or two side by side. There is no tab strip: the sidebar gets you around. A click opens in
the pane it was made in, Command-click on the right, Shift-click in a new window. Files and web
pages open on the right and Settings on the left, whichever side the click was on. A sidebar row
whose page is already open on the right goes there instead of showing it twice.

## iPhone

- Glass is for navigation chrome only, with nothing drawn over it. Check layering on a device:
  Simulator renders glass flat and hid a blank card.
- Do not use SwiftUI `.mask()` on the sidebar. The composer's portal card clips with a fixed radius,
  not a concentric shape.
- Sends look durable at once. Only a failure shows; there is no send status or connection banner.
- Unread is one dot, never a number.
- Small controls scale when pressed and full-width rows highlight. `.plain` on something tappable is
  a defect.
- SF Symbols only where the system owns the grammar: menus, back, checkmarks. Product icons are
  Hugeicons.
- Forms use Cancel and a verb, information sheets use Done, pushed screens use the system back
  button. Sheets keep the system bar on every screen.

## Recording a rejection

When a design is rejected, add one line to its section with the reason. Do not keep a log.
