import type * as React from 'react';
import { messagePreviewLine } from '../../chats/message-preview-line.ts';

const snippetWindowChars = 220;
const snippetLeadInChars = 40;

export function renderSnippet(content: string, query: string): React.ReactNode {
    const text = messagePreviewLine(content);
    const terms = query.split(/\s+/u).filter(Boolean).map(escapeRegExp);
    if (terms.length === 0) {
        return clipSnippet(text, 0);
    }

    const pattern = new RegExp(`(?:${terms.join('|')})`, 'giu');
    const firstMatch = text.search(pattern);
    const start = firstMatch <= snippetLeadInChars ? 0 : firstMatch - snippetLeadInChars;
    const window = text.slice(start, start + snippetWindowChars);

    const runs: { end: number; start: number }[] = [];
    for (const match of window.matchAll(pattern)) {
        const previous = runs.at(-1);
        if (previous && /^\s*$/u.test(window.slice(previous.end, match.index))) {
            previous.end = match.index + match[0].length;
        } else {
            runs.push({ end: match.index + match[0].length, start: match.index });
        }
    }

    const nodes: React.ReactNode[] = [];
    if (start > 0) {
        nodes.push('…');
    }

    let cursor = 0;
    for (const run of runs) {
        if (run.start > cursor) {
            nodes.push(window.slice(cursor, run.start));
        }
        nodes.push(
            <mark className="search-results__hit" key={start + run.start}>
                {window.slice(run.start, run.end)}
            </mark>
        );
        cursor = run.end;
    }
    if (cursor < window.length) {
        nodes.push(window.slice(cursor));
    }
    if (start + snippetWindowChars < text.length) {
        nodes.push('…');
    }

    return nodes;
}

function clipSnippet(text: string, start: number): string {
    const window = text.slice(start, start + snippetWindowChars);
    return start + snippetWindowChars < text.length ? `${window}…` : window;
}

function escapeRegExp(value: string): string {
    return value.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);
}
