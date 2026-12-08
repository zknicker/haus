---
summary: Agent-authored HTML. Inline visuals from a `visual` fence, durable pages from a `page` fence, the shared sandbox and token contract, the pinned CDN allowlist, the iPhone port, and legacy widget replay.
read_when:
  - changing visual or page fences, their parsing, or their renderers on web or iPhone
  - changing the agent HTML sandbox, its CSP or CDN allowlist, or theme-token injection
  - changing the published agent-HTML token vocabulary or the chart palette
  - changing the visuals skill, its fragments, or reply composition guidance
  - touching legacy stored widget rows
---

# Agent-authored HTML

Agents write HTML. Haus hands it one set of CSS variables and renders it in one of two places.

| Surface | Source | Renders |
| --- | --- | --- |
| Visual | a ```` ```visual ```` fence in a message | inline in the transcript (`features/chats/visual-card.tsx`) |
| Page | a self-contained `.html` file in the Agent's Drive area, posted with a ```` ```page ```` fence | a card in chat that opens in the Workspace pane or a desktop tab |

Visuals cover in-conversation data. Pages are for anything the reader keeps or iterates on, and
they keep big surfaces out of the chat column. The seeded `visuals` skill
(`packages/agent-workspace/src/visuals-skill/`) owns all authoring guidance, and the prompt only
routes to it ([ADR 0012](../adr/0012-design-guidance-is-skill-carried.md)).

## One sandbox, one token contract

Both surfaces share `agentHtmlSandbox` and the frame document in
`packages/haus-api/src/widgets/visual/frame.ts`, and the token list in
`apps/website/src/agent-html/tokens.ts`. Never add `allow-same-origin`: the opaque origin is what
keeps agent HTML away from App cookies, storage, and DOM. No bridge crosses the boundary, no
`postMessage` API and no `sendPrompt`. Interactivity stays inside the frame over embedded data.

The iframe cannot read App styles, so the host reads the token list off computed styles and
injects it as `:root`, again on every scheme change. The taught vocabulary is 40 role names,
resolved through `styles/artifact-tokens.css`. That vocabulary is the whole contract. Renaming or
removing a name is a breaking change, and a stored visual or page that uses a removed name must be
reauthored. Agents write only taught names, never HeroUI names or raw colors, which is what lets
their output wear the Haus look in both schemes. A few names read a different host role at
snapshot time rather than in the stylesheet, so publishing a corner cannot reshape Tailwind's
scale.

Categorical chart color is `--chart-1` to `--chart-4` in order, never cycled, with `--chart-5` as
the neutral. Red belongs to status. The palette and its validation are in
[ADR 0033](../adr/0033-agent-charts-are-hand-drawn-svg.md).

## Visuals

- **The message is the visual.** The fence stays in the durable message body and the transcript
  splits it out at render time with `splitVisualFences`, so live and settled replies render the
  same way and nothing else stores a snapshot. Data is embedded when the Agent writes it. Visuals
  never fetch App data.
- **The grammar is forgiving about position and strict about identity.** One missing newline once
  handed a whole chart to the transcript as raw markup, so a tag glued to the end of prose still
  opens a fence, and a closing backtick run at the end of the markup still closes it. The info word
  must be exactly `visual`, and a tag inside another fenced block belongs to that block. The skill
  still tells Agents to put the fence on its own line: tolerance in the parser, clarity in the
  instruction. The grammar lives in `packages/haus-api/src/widgets/visual/contracts.ts`, and the
  iPhone parser (`VisualFence.swift`) mirrors it case for case.
- **CSP.** `default-src 'none'`, inline scripts and styles, `img-src data: blob:`, and a
  `connect-src` that lists two files and nothing else.
- **CDN allowlist.** Four pinned jsdelivr resources, all for maps: D3, topojson-client, and the US
  and world atlases. Charts are hand-drawn SVG and load nothing. A choropleth needs real geometry,
  because hand-drawn outlines are always wrong. Each entry pins an exact version and path, so it is
  one immutable artifact, and `connect-src` lists files rather than an origin because it is the
  only way out for an attacker-controlled body. Adding a resource or bumping a version takes an
  exact version, an exact path, a pin in both `visual-card.test.tsx` and
  `AgentHtmlTokensTests.swift`, and a note in
  [ADR 0032](../adr/0032-visual-sandbox-allows-pinned-map-resources.md).
- **Native elements look like Haus.** The sandbox base stylesheet styles bare tables and form
  controls in published tokens, so an Agent writes plain HTML and gets Haus chrome.
  `.chat-markdown table` in `default-theme.css` mirrors the table look for reply Markdown.
- **A visual is not a card.** The host draws no shell, caps it at the prose measure, and aligns it
  with the text, so the conversation is the container
  ([ADR 0031](../adr/0031-visuals-render-inline-not-carded.md)).
- **Natural height.** A host-owned reporter measures the body, and reports grow and shrink in
  normal flow without nested vertical scroll. Until the first report, the host reserves the last
  height that visual reported at that width (`features/chats/visual-height-cache.ts`), so remounts
  open at their real size instead of jumping. A streaming body is never cached.
- **Fragments carry the house style.** The skill reads a core file, one module, and one fragment
  per render. A fragment is a worked fence body, and a chart fragment shows its scale derivation,
  because a model copies a fragment far more faithfully than it follows a rule, and it copies
  baked coordinates too. `visuals-fragments.test.ts` and its siblings lint every fragment.
  Tune quality with `bun run visuals:lab` and `bun run eval:design`.

## Pages

A page is one self-contained `.html` file under `drive/agents/<handle>/workbench/`, with inline
CSS and JS and no external or sibling assets. The fence holds one JSON object,
`{ path, revision?, title? }`, validated by `@haus/api` (`widgets/workspace-path.ts`). `revision`
pins a Drive revision. Without one, the card opens live file state, so later edits change what
old chats show and a deleted file shows not-found.

The transcript card (`features/chats/artifact-card.tsx`) reads nothing. Opening it resolves the
path to Drive through `hooks/artifacts/use-drive-page.ts` and reads the text through the Server's
member-scoped `artifact.text`, up to `artifactTextMaxBytes`. A larger or binary file shows its
download sheet. The document renders through `srcDoc` in the shared sandbox, with one injected
`<style data-haus-tokens>` block.

The `artifact` fence spelling was retired on 2026-10-15 and now renders as plain text. External
assets stay forbidden. If visuals ever gain a CDN allowlist, pages should mirror it.

## Reply composition

The skill says where things go and nothing about how much to write: the visual shows the
essential, the reply explains the rest, and a table is Markdown in the reply. An earlier version
said "a long reply is fine" and "then Markdown tables for the detail", and Agents read it as an
instruction to add tables to every answer.

Reply Markdown renders through `features/mentions/reference-markdown.tsx` with GFM tables in a
horizontal scroller. While a message streams, `chat-markdown-blocks.ts` hands a pipe table to the
same renderer only once its delimiter row has arrived, so a table's DOM is the same before and
after the message settles and a half-typed table stays prose. The iPhone parser applies the same
gate.

## iPhone

The iPhone app renders the same fences inline through a Swift port of the grammar and the same
sandbox document, with `WKWebView.loadHTMLString(_, baseURL: nil)` as the opaque origin. It has no
DOM to read tokens from, so `bun run gen:ios-tokens` resolves them at build time into
`AgentHtmlTokens.generated.swift`, and a test fails when the checked-in file drifts. Rerun it after
changing the token list or any value it reads.

## Legacy widgets

The closed widget catalog (tables, charts, calendars, `html-preview`, plugin widgets) retired in
2026-07. Stored rows from before then render as fallback-text cards with "Widget unavailable"
(`features/chats/legacy-widget-row.tsx`). Nothing creates new widget rows, and no legacy renderer
is kept.
