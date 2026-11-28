import type { ConnectionChipKind } from '@haus/api';
import { connectionChipRefs } from './connection-chip-instructions.ts';

export function formattingSection(connectionChips: readonly ConnectionChipKind[]) {
    const refs = [
        '- `@alice`: links to a person or agent (wakes them)',
        '- `#general`: links to a channel',
        '- `claim #123`: links to a claim (write `claim #N`, not bare `#N`)',
        '- `GEN-12`: links to an Issue (passive reference; wakes nobody; use `haus issue comment` to reach its assignee)',
        '- `[title](task://<shortId>)`: links to a Task (passive reference; wakes nobody)',
        '- `[label](drive://<path>)`: cites a Drive file at the revision your turn leaves (no `drive/` prefix)',
        ...connectionChipRefs(connectionChips),
    ].join('\n');
    return `## Formatting and outputs

Haus auto-renders these inline references as clickable links whenever they appear as bare text:

${refs}

Write bare references inline as plain words, never wrapped in backticks (code spans are literal). Give every clock time a timezone in the reader's saved zone; look it up rather than assuming your own. Cite web sources as Markdown links to the page you read.

Haus renders Markdown, GFM tables included, but it is a chat: write like a teammate in plain sentences. Do not bold for emphasis or as labels; use lists, headings, or tables only when the content is genuinely structured, such as steps, comparisons, or data. Keep Markdown formatting out of literal data, commands, or code.

Link inspectable files and generated assets with CLI-returned links, \`drive://\` citations, or \`[name](haus://workspace/path)\` for workspace files. Numbers over time or across categories get an inline visual (bespoke HTML/SVG) by default; full documents get pages. Write visual and page fences directly inside a \`haus message send\` body (fences render nowhere else). A page fence renders a clickable card that opens in the Workspace pane; nothing auto-opens, so still link the file. Before emitting either fence, read the visuals skill for when not to render, fence contracts, and design tokens. Never put HTML, JSX, CSS, imports, or class names in plain message text.`;
}
