import { countCodeLines } from '../../lib/code-language.ts';

export const traceFoldLines = 8;

const traceFoldThreshold = 11;

export interface TraceLineFold {
    readonly head: string;
    readonly hiddenLines: number;
}

export function foldTraceLines(text: string) {
    const lines = countCodeLines(text);
    if (lines < traceFoldThreshold) {
        return null;
    }
    return {
        head: text.split('\n', traceFoldLines).join('\n'),
        hiddenLines: lines - traceFoldLines,
    } satisfies TraceLineFold | null;
}

export function formatTraceFold(hiddenLines: number | null, isExpanded: boolean) {
    if (isExpanded) {
        return 'Show less';
    }
    if (hiddenLines === null) {
        return 'Show more';
    }
    return `Show ${hiddenLines.toLocaleString()} more ${hiddenLines === 1 ? 'line' : 'lines'}`;
}
