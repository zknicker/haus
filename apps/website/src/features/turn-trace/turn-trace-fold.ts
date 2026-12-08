import { countCodeLines } from '../../lib/code-language.ts';

export const traceFoldLines = 8;

const traceFoldThreshold = 11;

export interface TraceLineFold {
    readonly head: string;
    readonly hiddenLines: number;
}

export function foldTraceLines(text: string): TraceLineFold | null {
    const lines = countCodeLines(text);
    if (lines < traceFoldThreshold) {
        return null;
    }
    return {
        head: text.split('\n', traceFoldLines).join('\n'),
        hiddenLines: lines - traceFoldLines,
    };
}

export function formatTraceFold(hiddenLines: number | null, isExpanded: boolean): string {
    if (isExpanded) {
        return 'Show less';
    }
    if (hiddenLines === null) {
        return 'Show more';
    }
    return `Show ${hiddenLines.toLocaleString()} more ${hiddenLines === 1 ? 'line' : 'lines'}`;
}
