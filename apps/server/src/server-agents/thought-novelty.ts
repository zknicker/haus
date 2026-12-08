/**
 * The deterministic checks on a phrased thought before it shows (ADR 0036): a
 * line that names the machinery instead of the work is dropped, and a line
 * that rewords one the run already showed continues that work rather than
 * starting a new one. The summarizer is asked for both; these catch what it
 * lets through.
 */

import { agentThoughtTextMaxLength } from '@haus/api';
import type { ThoughtStream } from './agent-thought-summarizer.ts';

export const thoughtRepeatOverlap = 0.6;

export interface PhrasedThought {
    stream: ThoughtStream;
    text: string;
}

export function judgeThoughtLine(
    line: PhrasedThought,
    context: { finding: boolean; previous: readonly string[]; request?: string | null }
): PhrasedThought | null {
    const { previous } = context;
    if (namesMechanism(line.text, context.request)) {
        return null;
    }
    if (previous.length === 0) {
        return { stream: 'new', text: line.text };
    }
    const finding = context.finding && !opensWithIng(line.text);
    let stream: ThoughtStream = finding ? 'new' : line.stream;
    if (stream === 'new' && repeatsShownLine(line.text, previous)) {
        stream = 'still';
    }
    if (stream === 'new') {
        return { stream, text: line.text };
    }
    const text = opensWithIng(line.text)
        ? withinLength(`Still ${line.text.charAt(0).toLowerCase()}${line.text.slice(1)}`)
        : line.text;
    const normalized = normalizeThoughtLine(text);
    const earlierStill = previous.filter((earlier) => /^still\b/iu.test(earlier));
    return previous.some((earlier) => normalizeThoughtLine(earlier) === normalized) ||
        repeatsShownLine(text, earlierStill)
        ? null
        : { stream, text };
}

function withinLength(text: string): string {
    const words = text.split(' ');
    while (words.join(' ').length > agentThoughtTextMaxLength && words.length > 2) {
        words.pop();
    }
    return words.join(' ').replace(/[\s,;:–—-]+$/u, '');
}

function opensWithIng(text: string): boolean {
    return /^[A-Za-z]+ing\b/u.test(text.trim());
}

export function repeatsShownLine(line: string, shown: readonly string[]): boolean {
    const normalized = normalizeThoughtLine(line);
    return shown.some(
        (earlier) =>
            normalizeThoughtLine(earlier) === normalized ||
            thoughtWordOverlap(earlier, line) >= thoughtRepeatOverlap
    );
}

export function namesMechanism(line: string, request?: string | null): boolean {
    const allowed = new Set(
        (request?.toLowerCase().match(mechanismPattern) ?? []).map((word) => word.trim())
    );
    return (line.toLowerCase().match(mechanismPattern) ?? []).some(
        (word) => !allowed.has(word.trim())
    );
}

export function thoughtWordOverlap(first: string, second: string): number {
    const a = contentWords(first);
    const b = contentWords(second);
    const shared = [...a].filter((word) => b.has(word)).length;
    const union = new Set([...a, ...b]).size;
    return union === 0 ? 0 : shared / union;
}

export function normalizeThoughtLine(line: string): string {
    return line
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, '')
        .replace(/\s+/gu, ' ')
        .trim();
}

function contentWords(line: string): Set<string> {
    return new Set(
        normalizeThoughtLine(line)
            .split(' ')
            .filter((word) => word && !glueWords.has(word))
            .map((word) => (word.length > 3 ? word.replace(/s$/u, '') : word))
            .map((word) => verbClasses.get(word) ?? word)
    );
}

const mechanismPattern =
    /\b(?:cli|jq|curl|wget|grep|ripgrep|sed|awk|json|yaml|xml|html|markdown|stdout|stderr|endpoints?|apis?|http|urls?|regex|tags?|pars(?:e|es|ing|er)|scrap(?:e|es|ing|er)|command line|terminal|shell)\b/gu;

const verbClasses = new Map(
    Object.entries({
        check: [
            'checking',
            'reading',
            'reviewing',
            'scanning',
            'skimming',
            'looking',
            'examining',
            'inspecting',
            'studying',
            'going',
        ],
        fetch: [
            'fetching',
            'pulling',
            'getting',
            'retrieving',
            'gathering',
            'grabbing',
            'loading',
            'finding',
            'collecting',
            'querying',
        ],
        weigh: ['comparing', 'weighing', 'evaluating', 'assessing', 'judging'],
        sum: ['summarizing', 'analyzing', 'identifying', 'extracting', 'highlighting', 'noting'],
    }).flatMap(([verb, words]) => words.map((word) => [word, verb] as const))
);

const glueWords = new Set([
    'a',
    'again',
    'an',
    'and',
    'first',
    'for',
    'from',
    'hmm',
    'i',
    'im',
    'in',
    'its',
    'my',
    'next',
    'now',
    'of',
    'ok',
    'on',
    'still',
    'the',
    'their',
    'this',
    'to',
    'with',
]);
