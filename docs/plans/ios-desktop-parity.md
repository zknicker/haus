---
summary: Inventory for bringing the Haus iPhone app (apps/ios-swift) up to the current desktop App design. Each desktop change is listed with what desktop does now, the iPhone's current state, the native iOS target, and its slice (A Captains and navigation, B Captain profile sheet, C Chat), or why it does not apply. It also covers which design tokens flow to Swift, a proposed generator for a HausUI token file from default-theme.css, Swift file ownership for three parallel slices, and the shared seam to land first.
read_when:
  - planning, briefing, or reviewing the iPhone desktop-parity pass
  - changing iPhone Captain tiles, pins, Captain folders, the tab bar, or Home's prompt
  - changing the iPhone Captain profile, New Captain, or a Task's Started by / Status details
  - changing iPhone transcript bubbles, day dividers, Task run steps, or composer motion
  - adding or generating HausUI design tokens from apps/website/src/styles/default-theme.css
---

# iPhone desktop parity

Written 2026-12-07 from the uncommitted desktop work on `claude/haus-openbot-comparison-798e4e`
(`git diff HEAD`: capy-shell, agent panel, profile modal, bubble transcript, tokens) and main up to
#560. Direction (settled): the iPhone stays native SwiftUI but follows the desktop design language,
with Captains as an avatar grid like the desktop sidebar. Chrome follows the Capy measurements: a
49 pt icon-only tab bar, a 47 pt accessory and composer, 44 pt circles, plain lists, and Inter.
Removed Server procedures get no compat stubs. Related plans: [ios-rearchitecture.md](ios-rearchitecture.md),
[ios-capy-parity-audit.md](ios-capy-parity-audit.md), [ios-duo-layout.md](ios-duo-layout.md).
Current iPhone behavior is in [ios.md](../internals/ios.md). Swift paths are relative to
`apps/ios-swift/Sources/`, web paths to `apps/website/src/`.

## Slice A: Captains and navigation

**A1. Pinned Captains are a tile grid.**
- **Desktop:** each person pins Captains (`agent.pins` → `{unpinnedAgentIds}`, `agent.setPinned`;
  every Captain starts pinned). A pinned Captain is a tile: a 48px avatar with the name centred
  under it, faded rather than ellipsized. Tiles are start-aligned and evenly spaced, with an unread
  badge and a presence dot, and right-click offers Pin/Unpin optimistically
  (`capy-shell/captain-tiles.tsx`, `captain-pins.ts`, `hooks/members/use-agent-pins.ts`).
- **iPhone now:** two grids and no pins. The phone grid (`HausUI/Home/CaptainTilesGrid.swift`) has
  63 pt marks over 15 pt names, centred, up to four columns. Under stock bars,
  `CaptainAvatarGrid.swift` draws 38 pt avatars with no names. Every Captain is a tile.
- **Target:** read `agent.pins` on mount and on foreground (no event carries pins). Only pinned
  Captains are tiles, and the long-press menu gains Pin/Unpin, written optimistically. Use one grid
  with two densities, each with the name under the avatar and a trailing fade.

**A2. Unpinned Captains are rows, and folders group them.**
- **Desktop:** loose unpinned Captains come first as 24px-avatar rows. Then each folder follows in
  creation order (`captainFolder.list/create/rename/delete/move`, each returning the full list):
  a muted, regular-weight label that folds, with the fold kept per device, over its rows. A folder
  menu offers Rename and Delete folder. A row menu offers Move to folder (each folder, the current
  one ticked), New folder…, and Remove from folder. The Captains label's "…" holds New folder
  (`captain-rows.tsx`, `captain-groups.ts`, `captain-folder-*.tsx`, `use-captain-folders.ts`).
- **iPhone now:** missing. There is no model, transport, or Captain rows.
- **Target:** tiles, then loose rows, then a folding label per folder over its rows, using the
  `DenseListRow` anatomy (24 pt mark, 14 pt label, 6 pt unread dot). The fold is kept in
  `UserDefaults` per Server, beside `ListColumnPreference`. A row's long press offers
  `Menu("Move to folder")` (checkmark on the current one), New folder… (alert with a text field),
  and Remove. A folder label's long press offers Rename and Delete. The Captains label gets a `…`
  menu with New folder. No drag, as on desktop.

**A3. Home is the sidebar, with a prompt.**
- **Desktop:** the sidebar holds Captains, then Projects with #all first, then Tasks, then People
  when there are any. A Task row is one line: disc, title, and unread dot; an accent "Waiting on
  you" dot leads it and those Tasks sort first. Section labels are 13px muted and fold. Home is a
  "Start a Task" `PromptInput` `sm`, with a Project chip above it and Machine and model pickers
  below (`capy-shell.md`, `home-composer.tsx`).
- **iPhone now:** the regular-width list column already mirrors the sidebar
  (`HomeSidebarSections.swift`, `HausAppModel/HomeSidebar.swift`). The phone Home is tiles, then
  **Recent** and Tasks (`HomeTabView.swift`, `HomeLists.swift`); desktop has no Recent. The prompt
  is `AskAnythingComposer` and `NewTaskScreen`, opened from the 47 pt Ask anything accessory.
- **Target:** the phone Home draws the list column's sections, with folding labels, the "Waiting
  on you" dot and its sort order. Recent is dropped and unread rides each row (ADR 0038). Ask
  anything stays the prompt, with the "Start a Task" placeholder. **Decided (Zach, 2026-12-07):**
  Home drops Recent and mirrors the desktop sidebar's sections on every width.

**A4. The desktop rail sections become the tab bar.**
- **Desktop:** the icon rail holds Issues, Tasks, Drive, and Activity, with Settings and the
  avatar menu at the bottom (`shell/shell-rail.tsx`, `capy-rail-sections.tsx`). Projects live in
  the sidebar.
- **iPhone now:** the tabs are Home · Projects · Tasks · You · Search
  (`HausAppModel/Router/HausRoute.swift`), drawn by `HausBottomChrome` as a 49 pt icon-only
  capsule. Drive sits under You, and there is no Issues surface.
- **Target:** five icon-only tabs after the rail: Home (the sidebar, Projects included) · Tasks ·
  Drive · Activity · Search. You and Settings move to the viewer's avatar in Home's header, as the
  rail's avatar menu does. Activity is a new tab screen after the desktop Activity page: the
  Captain activity strip on top, then the log. Drive leaves You and becomes a tab root.
  **Decided (Zach, 2026-12-07):** the fourth tab is Activity. Issues comes later (see Later).
  **Decided (Zach, 2026-12-07):** the Inbox leaves Home's list and becomes its own tab, second:
  Home · Inbox · Tasks · Drive · Activity · Search. Its symbol is `tray`, and the open Decisions'
  count is the tab's native badge (`.badge`), hidden at zero; the custom bar draws the same red
  count bubble. Inbox rows keep their dot.

**A5. Task list rows.**
- **Desktop:** rows are grouped by activity: Working, Needs you, Waiting, Idle, Failed. A row has
  the starter's 18px avatar, a code (the Issue code with +N, or the short id), the title, and
  Project and model badges. It shows the Machine only when the list spans several, then the age
  (`tasks/task-list-rows.tsx`, `task-list-badges.tsx`).
- **iPhone now:** the groups exist (`HausUI/TasksTab/TaskListSections.swift`). A row is a disc,
  the title, and a Project · model subtitle.
- **Target:** lead each row with the starter avatar and the code, and order the groups as desktop
  does.

## Slice B: Captain profile sheet

**B1. One profile surface.**
- **Desktop:** the Captain profile modal, titled "Captain", is the only profile editor. It opens
  from a tile or row menu, the DM header's •••, a tab menu, and the panel's ••• (labelled
  Actions). The photo sits centred on top, with upload or generate. The name is edited in place
  with the handle under it, then one flat list of cells. The panel lost its Profile drill-in
  (`members/agent-profile/captain-profile-*.tsx`, `captain-avatar-editor.tsx`, `specs/agent-profile.md`).
- **iPhone now:** two surfaces. `HausUI/Chat/AgentProfileDetailsView.swift` is read-only and is
  pushed from `ChatDetailsView`. `HausUI/Settings/AgentProfileView.swift` edits, in Identity icon
  rows, an execution section, Automations, stopped claims, and Stop.
- **Target:** one `CaptainProfileSheet`, a `.large` sheet with an inline "Captain" title and
  Cancel and Save. It opens from a tile or row long press, the Chat header's More, Chat details,
  and Settings > Captains. `AgentProfileDetailsView` is deleted. Stopped claims and Automations
  stay as rows under the cells.

**B2. Flat rows with value-only triggers.**
- **Desktop:** cell rows (`components/ui/cell-row.tsx`). The label is 13px medium ink at the
  start, and only the trailing trigger is interactive: a compact ghost that hugs the value and a
  chevron, with an 8% ink wash. Rows sit flat with `--surface-separator` hairlines, no card, no
  inset.
  - Description and Conversation style (Owner and Admin only) are edited in popovers.
  - Signature emoji.
  - Color, Project, Machine, and Model apply as they change.
  - Created.
  - A Member sees every cell as a fact.
- **iPhone now:** grouped cards (`SettingsListGroup`, 22 pt corners), leading icons and
  `DisclosureRow` chevrons. There is no Conversation style or Color, and
  `NewCaptainFormView.swift` is a separate form.
- **Target:** a `.plain` `List` with surface-separator rows, no icons and no cards. Each row is a
  `LabeledContent` whose trailing value is the trigger.
  - Pickers are a `Menu` labelled with the value and `chevron.up.chevron.down`.
  - Text cells push `DescriptionEditorView`, reused for Conversation style with the 280 and 2000
    character limits.
  - Conversation style reads `agent.conversationStyle` and writes `agent.updateConversationStyle`.
  - Color is a `Menu` of the 11 presets with swatches plus Automatic, through `agent.setColor`
    (null means derived).
  - Facts are muted text.
  - New Captain moves to the same layout: photo and name on top, **Create Captain** to confirm.

**B3. Delete Captain is red text.**
- **Desktop:** the footer holds **Delete Captain** as `danger-soft`: red text, an outline at 14%
  ink, no fill, and a danger wash on hover. Filled `danger` stays for the confirm button.
- **iPhone now:** there is no Delete. Stop lives in `CaptainStopSection`.
- **Target:** for Owners and Admins, the last row is `Button("Delete Captain", role:
  .destructive)` as plain red text, confirmed by a `confirmationDialog`. Stop, Restart, Start fresh
  session, and Full reset go in the sheet toolbar's `…` menu, matching the panel's Actions.

**B4. A Task's details.**
- **Desktop:** the Task panel's Details lists plain values in one column:
  - **Started by:** the origin author and place ("Zach · #product", "DM", "Blippy's Captain
    chat"). It has a chevron and opens the origin message; with no origin it shows the creator
    alone.
  - **Status:** the activity, or Archived. The header chip is gone.
  - **Machine**, with its health when not healthy.
  - **Model**.

  The transcript's "started from" head row is gone (`agent-panel/task/task-started-by.tsx`).
- **iPhone now:** `TaskChatPresentation.swift` heads the transcript with **Started from #channel**.
  The `TaskPaneView` header carries the activity chip.
- **Target:** a Details section in the Task pane and the Task chat's details, with Started by,
  Status, Machine, and Model as `LabeledContent`. Started by is a button row to the origin. The
  head row and the header chip are removed.

B's sheet must not absorb the Captain panel Overview, which is listed under Later.

## Slice C: Chat

**C1. Bubble transcript.**
- **Desktop:** OpenBot-style messaging in Captain chats, Projects, and DMs.
  - **Agents** sit at the start edge. A 30px avatar sits 12px from the bubble, centred on its first
    line. The name above is 13px/500 in the agent's colour, lifted 82% toward the ink.
  - **People** sit at the end edge with no avatar. The viewer has no name; others' names are muted.
  - **Bubble shape:** 8/14px padding, a radius of the padding plus half a line (a capsule at one
    line), hugging the text up to `min(42rem, 75%)`.
  - **Fills:** an agent's bubble is neutral in light and 9% ink in dark. The viewer's bubble is the
    chat owner's colour (else the accent), with black or white ink. A peer's bubble is that tint at
    16%.
  - **Rhythm:** a new author starts about 22px down; the same author within 5 minutes stacks 4px
    down without a repeated name.

  Source: `chats/chat-transcript-{agent,user}-turn.tsx`, `transcript-turn-tint.ts`,
  `transcript-row-adjacency.ts`.
- **iPhone now:** three styles (`HausUI/Chat/TranscriptStyle.swift`):
  - `.assistant`: the person's bubble trails, with a fixed 12 pt corner and a neutral fill
    (`MessageBubble.swift`). The Captain writes full-width prose.
  - `.roster`: Projects.
  - `.stream`: every place at regular width, with no bubbles.

  There is no agent colour.
- **Target:** one `.bubbles` style at both widths for every place except Task chats.
  - The radius is the vertical padding plus half the body line, so it tracks Dynamic Type.
  - The 75% cap reuses `TranscriptTrailingColumn`, plus a mirrored leading column.
  - The name ink and the self and peer tints come from the resolved agent colour (seam).
  - Long press keeps the message drawer.

**C2. Day divider.**
- **Desktop:** hairlines around a neutral soft `Chip` (`sm`, 12px), no longer accent
  (`components/chats/day-divider.tsx`).
- **iPhone now:** `.separator` rules around a semibold `.caption` secondary label
  (`TranscriptDayDivider.swift`).
- **Target:** a capsule chip, `.caption` regular in the ink on `HausPalette.fill` with 3×8 pt
  padding. The rules are the token hairline (dark: ink at 10%), one device pixel high.

**C3. Task run steps.**
- **Desktop:** in Task chats the Task agent writes prose: no avatar, name, or bubble, at the same
  left edge, up to a 42rem measure.
  - Each run's steps sit above its prose. A settled run folds to "Worked for 1m 4s · 6 steps" (or
    "Failed …" / "Stopped …"). A live run reads "Working · …", open, with its newest step
    shimmering.
  - A run with no message sits after the message that woke it.
  - Reads: one `agent.executionOutlines` batch, with runs from `agent.turns` and
    `TaskDetail.activeRunId`. `agent.onExecutionJournal` drives the live run.
  - Any reader of the Task chat may read the Task agent's journal (ADR 0048 amendment).
  - The model and Machine show once, in the composer footer.

  Source: `tasks/run-steps/`, `tasks/conversation/task-run-*`, `specs/chat-timeline.md`.
- **iPhone now:** steps show only in the Turn Details sheet, and only for Owners and Admins
  (`HausUI/TurnTrace/`, `HausApp/HausStoreTurnDetails.swift`).
- **Target:** a run-steps row in `TaskChatView` above each run's prose. `TraceFoldLabel` is the
  fold line; expanded, it shows `TurnJournalSteps` with `LiveShimmer` on the live step. Placement
  is by `runId`, from a tested port of `task-run-placement.ts`. Drop the role gate for Task agents
  only. Captain chats never show steps.

**C4. Composer expand motion and Task delivery.**
- **Desktop:** the compact composer rests as a capsule (radius half its height). It expands to the
  ×5 squircle only when the text needs a second line at the compact width, or when there are
  attachments. Height, radius, text, and actions move as one critically damped spring: 0.15 s
  visual duration, no bounce, instant under Reduce Motion. Task composers have no delivery control.
  They send the per-device **When a Task is working, new messages** preference: Steer (the
  default), Interrupt, or Queue (`servers/chat/composer-layout-motion.ts`,
  `settings/preferences/task-delivery-row.tsx`).
- **iPhone now:** corners go from 25 to 28 pt with `.spring(response: 0.28, dampingFraction: 0.88)`
  (`ComposerGlassSurface.swift`). The dense corner is fixed at 16 pt, and no delivery mode is
  sent.
- **Target:** the resting corner is `height / 2` (a true 47 pt capsule) and the expanded corner is
  `radius × 5` from the tokens, on `.spring(duration: 0.15, bounce: 0)`. Add a Settings > General
  picker, kept per device, whose value Task-chat `chat.send` sends.

**C5. Replies, footnotes, reactions.**
- **Desktop:** a reply leads with a muted `xs` caption ("You replied to Blippy") over a faded
  mini-bubble of the parent: no fill, a hairline edge, the bubble's radius, at most 70% wide, two
  lines, with the reply overlapping it by 6px. Cause footnotes and sticker reactions sit under the
  bubble, on its side.
- **iPhone now:** an elbow strip (`InlineReplyStrip.swift`), `MessageCauseLine.swift`, and
  `Chat/Reactions/`.
- **Target:** the desktop stack inside C1's rows, with reactions aligned to the bubble's side.

## Later

These are separate slices, not part of this pass.

- **Issues** (Zach, 2026-12-07). An Issues list and an Issue screen on `issue.list` and `issue.get`,
  after `features/issues.md`. Its entry point (a tab or Home) is decided when the slice starts.
- **Captain panel Overview.** Desktop's Overview holds Needs you, Crew, Setup and Drive, plus the
  Issues and AGENTS.md tabs (`specs/agent-panel.md`). The iPhone's `ChatDetailsView` covers part
  of it.

## Not applicable on iPhone

| Desktop feature | Why |
| --- | --- |
| Desktop tabs, panes, tear-off, tab menus | iPhone navigation is the tab bar and push stacks. |
| Title bar, window band, traffic lights, Electron drag | There is no window chrome. |
| Hover card, tooltips, `TooltipGroup`, turn hover pill | iPhone has no hover. Long-press menus and the message drawer cover these. |
| Arrow cursor, `:focus-visible` rings, ⌥⌘1–4, ⌘., Alt+↑/↓ | These are pointer and keyboard rules. |
| Appearance > Text size | Dynamic Type covers it. |
| OLED and Charcoal themes, Home backgrounds | iPhone bakes the Default theme, as the existing generator does; a theme pass would come later. |
| Agent panel toggle and persistence; crew Task tabs | iPhone has Chat details, the Task pane, and `besideTaskID` instead. |

## Tokens

**What flows to Swift**
- **Type, by role:** desktop chrome is `sm` 13, reading `base` 14, metadata `xs` 12, and headings
  `lg` 18 and `2xl` 24. On the phone: reading `.body` (17), chrome `.subheadline` (15), metadata
  `.footnote` or `.caption`, headings `.title3` and `.title2`. At the dense regular width the sizes
  are exactly 14/13/12, as `HausDensity` already sets them. All of it is Inter through
  `hausFont(_:)` with `relativeTo:`, so Dynamic Type stands in for Text size.
- **Separators:** dark `--separator` is the ink at 10%, and `--surface-separator` is 8% inside
  raised surfaces. Light `--hairline` is black at 9%. The iPhone's `HausTone.hairline` is 7% in
  both schemes, and `HausPlatformColor.separator` is the system color; both move to generated
  values drawn at `1 / displayScale`.
- **Buttons:** `--button-height-md` is 28px and `-sm` 26px, at 13px text. Dense iPhone buttons
  draw at those heights inside a 44 pt `contentShape`. Chrome circles stay 44 pt (Capy).
- **danger-soft:** `--danger-soft-foreground` text in a frame of `--button-outline-edge` (ink at
  14%). On iPhone it is the red text of a destructive row; the frame applies to free-standing
  footer buttons only.
- **Cell rows:** the label is `sm` medium; the trigger is `sm` button height with an 8% ink press
  wash and a ×2 trailing hang.
- **Radii:** `--radius` is 6px.
  - Buttons and items use ×2, which is `HausRadius.medium` (12).
  - Overlay shells use ×3 (capped at 32), which is `.large` (16).
  - Multi-line fields use ×3. One-line fields and round actions are capsules.
  - A bubble's radius is its padding plus half a line.
  - `HausRadius.grouped` (22) has no desktop tier and retires with the grouped lists.
- **Transcript:**
  - Bubble padding 8/14, width fraction 0.75.
  - Name ink 82%, peer tint 16%, agent lift 9% (dark).
  - Gaps: 4 for a follow-up, ~22 for a new author.
  - The 11 `agentColorPresets` from `@haus/api`.

**How the existing generator works**
1. `scripts/agent-html-tokens/generate-ios-tokens.ts` (`bun run gen:ios-tokens`) collects the CSS
   cascade per scheme (`css-cascade.ts`). It reads the web's token stylesheets in `global.css`
   import order: Tailwind theme, HeroUI shared and default variables, HeroUI Pro,
   `product-tokens.css`, `artifact-tokens.css`, `default-theme.css`.
2. It resolves each name published in `agent-html/tokens.ts` through `resolve-token.ts`, which
   handles `var()`, `calc()` (`css-quantity.ts`) and `color-mix()` (`css-color.ts`).
3. It writes `[AgentHtmlToken]` string tables (`dark`, `light`) to
   `HausUI/Visuals/AgentHtmlTokens.generated.swift`.

`agent-html/generate-ios-tokens.test.ts` is the drift test. Color themes are left out on purpose.

**Proposed HausUI token generator**

Add `scripts/agent-html-tokens/generate-ios-design-tokens.ts`, reusing `collectCascade`,
`resolveVariable` and `resolveExpression` unchanged. It takes a declared list
(`hausUITokenNames`), each name with a Swift kind:
- **Colours:** `--background`, `--surface`, `--foreground`, `--muted`, `--default`, `--accent`,
  `--danger`, `--danger-soft-foreground`, `--separator`, `--surface-separator`, `--hairline`,
  `--button-outline-edge`.
- **Lengths:** `--text-xs` to `--text-2xl` and their line heights at `--text-scale: 1`;
  `--button-height-sm` and `-md`; `--radius`; `--spacing`; the `--transcript-bubble-*` padding.
- **Fractions:** `--transcript-name-ink`, `--transcript-peer-tint`,
  `--transcript-agent-bubble-lift`.

It writes `HausUI/Kit/HausDesignTokens.generated.swift`: an `enum HausDesignTokens` of
`HausTone(dark:light:)` colours (through `HausSwatch`, hex plus alpha) and `CGFloat` lengths
(1 px = 1 pt). The agent palette is emitted from `agentColorPresets` in the same file.
`gen:ios-tokens` runs both generators, and a second drift test mirrors the first. `HausPalette`,
`HausRadius`, `HausDensity` and `HausTextRole` then read the generated constants. Phone-only sizes
(the 17 and 15 Dynamic Type anchors, 44 pt targets, Capy chrome) stay hand-written.

## File ownership

A slice edits only files it owns, or new files. Briefs say: backup copy, never
checkout/restore/stash.

**Seam (one agent, landed before A, B and C start)**
- **Tokens:** the generator, `HausUI/Kit/HausDesignTokens.generated.swift`, and the rewiring of
  `HausUI/Kit/{HausPalette,HausFont,HausDensity}.swift` and
  `HausUI/Platform/{HausRadius,PlatformAppearance}.swift`. That adds `surfaceSeparator`,
  `dangerSoft`, `outlineEdge`, and the chrome, reading and metadata roles.
- **Models:**
  - `HausModels/IdentityModels.swift`: Agent `color` and `avatarColor`.
  - New `HausModels/AgentColor.swift`: presets and `resolveAgentColor` (color, then avatarColor,
    then FNV-1a over `id.utf16` mod 11), with a parity test against web ids.
  - New `HausModels/CaptainOrganization.swift`: Codable `AgentPins` and `CaptainFolder(s)`.
- **Routing:** a `.captainProfile(agentID)` presentation and an `\.openCaptainProfile`
  environment action in `HausAppModel/Router/{HausRoute,HausRouter}.swift` and
  `HausApp/AuthenticatedHausView{,+Routes}.swift`, pointing at a placeholder that B replaces. The
  `HausTab` enum becomes `home, tasks, drive, activity, search` (decided 2026-12-07), and each new
  tab gets a placeholder root for A to fill.
- **Task origin:** a `TaskOrigin` field in `HausUI/Tasks/TaskChatPresentation.swift`, shared by B4
  and C. The transcript head row is removed.
- **Frozen afterwards:** the seam files above, plus `HausApp/HausStore.swift` and
  `HausApp/IdentityPresentationAdapters.swift`. Slices add `HausStore+<Feature>.swift` extensions
  instead.

**Seam as landed (2026-12-07): frozen files and extension points**

Slices must not edit these files. To change one, ask the orchestrator.
- Tokens: `scripts/agent-html-tokens/generate-ios-design-tokens.ts`,
  `HausUI/Kit/HausDesignTokens.generated.swift`, `HausModels/AgentColorPresets.generated.swift`,
  `HausUI/Kit/{HausPalette,HausTone,HausFont,HausDensity,AgentTint}.swift`, and
  `HausUI/Platform/{HausRadius,PlatformAppearance,OpenCaptainProfileAction}.swift`. Change a value in
  `default-theme.css`, then run `bun run gen:ios-tokens`. Do not edit generated files.
- Models: `HausModels/{IdentityModels,AgentColor,CaptainOrganization}.swift` and
  `HausAppModel/CaptainOrganizationModel.swift`.
- Routing: `HausAppModel/Router/{HausRoute,HausRouter,TabPanes}.swift` and
  `HausApp/Router/AuthenticatedHausView+{Tabs,Sheets,Split,Rails,Destinations}.swift`.
  `AuthenticatedHausView+Roots.swift` is frozen except that A replaces `driveRoot` and
  `activityRoot` and B replaces nothing.
- Store: `HausApp/{HausStore,IdentityPresentationAdapters,HausStoreServerReload,HausStoreRealtime}.swift`.
- Task origin: `HausUI/Tasks/{TaskChatPresentation,TaskTranscriptItem}.swift`.

What the seam provides:
- **Tokens.** `HausDesignTokens.*` covers colours (`HausTone`), lengths (`CGFloat`, 1 px = 1 pt), and
  the transcript fractions. On top of it:
  - `HausTone.hairline`, `.surfaceSeparator`, `.dangerSoft`, and `.outlineEdge`, with matching
    `HausPlatformColor` accessors.
  - `HausPlatformColor.separator` (now the token, not the system colour) and
    `hairlineWidth(displayScale:)`.
  - `HausRadius.base`, `.medium` (base ×2, 12), `.large` (base ×3, 18), and `.expandedComposer`
    (base ×5, 30).
  - `HausRule` (horizontal or vertical): every divider and edge rule draws through it, in
    `HausPlatformColor.separator` (or `.surfaceSeparator` inside a raised surface) at one device
    pixel (`hairlineWidth(displayScale:)`), the native iOS hairline. Slices replace hand-drawn
    `Rectangle().frame(height: 1)` and `Divider()` rules in files they own with it.
  - The text roles `.reading`, `.chrome`, `.chromeEmphasized`, `.metadata`, `.denseReading`,
    `.denseChrome`, `.denseChromeEmphasized`, and `.denseMetadataRole`.
  - `HausDensity.buttonHeight` and `.buttonHeightSmall`.

  Canvas, card, ink, and fill keep their hand-tuned phone values. `HausRadius.large` moved from 16
  to 18 (decided 2026-12-07).
- **Agent colour.** `AgentSummary.color` and `.avatarColor` hold the colour fields.
  `resolveAgentColor(color:avatarColor:id:)` and `AgentSummary.resolvedColor` resolve them;
  `derivedAgentColor(id:)` gives the hashed fallback. `HausStore.agentTint(agentID:)` returns an
  `AgentTint` with `.color`.
- **Pins and folders.** `store.captainOrganization` (`CaptainOrganizationModel`) holds `pins`,
  `folders`, and `isPinned(_:)`. Its writes are `setPinned(_:agentID:)` (optimistic, and it rolls
  back on failure), `createFolder(named:filing:)`, `renameFolder`, `deleteFolder`, and
  `moveCaptain(_:to:)`. Launch and foreground read pins and folders; a Server switch resets them.
  A adds UI-facing helpers in `HausApp/HausStore+CaptainOrganization.swift`.
- **Routing.**
  - `HausTab` is `home, inbox, tasks, drive, activity, search`. The Inbox tab's root is the
    Decisions list; a Decision opens over it, and split it replaces the selection.
  - Channels and Project settings open in Home.
  - Settings are a sheet: `HausSheet.settings` with `router.settingsPath`, opened by
    `router.openSettings(_:)` or by any `.settings(...)` route.
  - The Captain profile is `HausSheet.captainProfile(agentID:)`, opened by
    `router.openCaptainProfile(_:)` or the `@Environment(\.openCaptainProfile)` action installed at
    the shell. It shows `CaptainProfilePlaceholder` until B swaps the `.captainProfile` case in
    `+Sheets.swift`, the one line B may edit there.
  - Drive's root is the existing Files browser; Activity's was a placeholder until A's Activity screen.
  - Nothing opens Settings from Home yet: A adds the header avatar and calls `router.openSettings()`.
  - Compact Projects now live only in Home's sidebar sections (A3). `ProjectsTabView` and
    `ListRails.you` are unused; A deletes them.
- **Task origin.** `TaskStartedByPresentation` (person, avatar, place, `origin: TaskOrigin?`, `text`)
  comes from `store.taskStartedBy(taskID:)` and `store.originPlace(_:)`. B4 renders it; C has no head
  row to keep. The transcript head row is gone, and the chat menu's "Open <place>" stays.
- **New files go beside the seam,** never into it: `HausStore+<Feature>.swift`,
  `HausAppModel/<Feature>Model.swift`, `HausUI/<Area>/<NewView>.swift`.

**A owns**
- `HausUI/Home/*`, `HausUI/TasksTab/*`, `HausUI/Adaptive/*`, `HausUI/Projects/*`.
- `HausUI/Shell/{HausTabBar,HausTabBarStrip,HomeTabView,HomeColumnHeader,AskAnythingCard,AskAnythingComposer,NewTaskPromptCard,ProjectsTabView,SearchTabView,FirstRunPanel,TabAvatarImage,ServerSwitcherSection}.swift`.
- `HausAppModel/{HomeSidebar,HomeLists,CaptainsModel,ListColumnPreference}.swift`.
- `HausApp/{HomeProjectsPresentationAdapters,TaskListAdapters,TasksTabScreen}.swift`.
- `HausUI/Drive/*` for the Drive tab root.
- New `HausApp/HausStore+CaptainOrganization.swift`, new `HausUI/ActivityTab/*`, and new
  `HausApp/ActivityTabScreen.swift`.
- `ProjectsTabView` is deleted once Home holds Projects. You's rows move behind the Home header
  avatar, and A wires the entry point to the existing `SettingsSheet`.

**B owns**
- `HausUI/Settings/{AgentProfileView,SettingsAgentModels,AgentExecutionSettingsSection,AgentRuntimeConfigurationView,DescriptionEditorView,CaptainStopSection,CaptainsSettingsView,ProfileHero,AvatarPhotoPicker,AgentAvatarGenerationView,SettingsRow,SettingsPickerRow}.swift`.
- `HausUI/Shell/NewCaptainFormView.swift`.
- `HausUI/Chat/{AgentProfileDetailsView,AgentProfilePresentation,ChatDetailsView}.swift`.
- `HausUI/Tasks/{TaskPaneView,TaskPaneSections,TaskPanePresentation,TaskPaneTabStrip,TaskDetailView}.swift`.
- `HausModels/AgentControlModels.swift`, `HausTransport/ProfileAvatarModels.swift`.
- `HausApp/{HausStoreProfiles,SettingsPresentationAdapters,TaskPaneAdapters}.swift`.
- New `HausUI/Settings/CaptainProfileSheet*.swift` and `HausUI/Kit/CellRow.swift`.

**C owns**
- In `HausUI/Chat/`: `TranscriptStyle`, `MessageBubble`, `MessageTimeline*`,
  `TranscriptRowGrouping`, `Transcript{Day,Time}Divider`, `InlineReply*`, `MessageCauseLine`,
  `MessageAuthorAvatar`, `MessageRowTint`, `Composer*`, `MessageComposer*`, `ChatScreen*`,
  `ChatHeader*`, `DenseCardSurface`, `Reactions/`, `MessageActions/`.
- `HausUI/Tasks/{TaskChatView*,TaskTranscriptItem,TaskChatMenu}.swift`, `HausUI/TurnTrace/*`.
- `HausApp/{ChatPresentationAdapters,TaskChatAdapters,HausStoreTurnDetails,AuthenticatedHausView+TaskChat}.swift`.
- New `HausUI/Settings/TaskDeliveryPreference.swift`, which General mounts through a seam hook.

**Order**
1. Land the seam.
2. Run A, B and C in parallel. A's tile menu and C's header More both call
   `openCaptainProfile`.
3. Run `bun run gen:ios-tokens` and the drift tests.
4. Run focused Swift tests per slice.
5. The orchestrator runs one full iOS gate and the Simulator proof while it holds the heavy lane.
