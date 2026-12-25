import { carriedHistoryCut } from '@haus/agent-prompt';

export type HistoryEntry =
    | { readonly kind: 'answer' | 'input'; readonly text: string }
    | {
          readonly input: unknown;
          readonly kind: 'tool';
          readonly name: string;
          readonly output: string;
      };

export interface CarriedHistory {
    readonly entries: readonly HistoryEntry[];
    readonly summary: HistoryEntry | null;
}

const shareOfWindow = 0.75;
const bytesPerToken = 2;
const entryBytes = 60;

const shareForRecent = 0.25;

type Reduction = (entry: HistoryEntry) => HistoryEntry | null;

const lessOfTools: readonly Reduction[] = [
    shortenOutput(2000),
    shortenOutput(200),
    shortenInput(2000),
    shortenInput(300),
    (entry) => (entry.kind === 'tool' ? null : entry),
];
const lessOfWords: readonly Reduction[] = [shortenText(2000), () => null];

export function fittedHistory({ entries, summary }: CarriedHistory, contextWindow: number) {
    const limit = contextWindow * shareOfWindow * bytesPerToken;
    const kept: (HistoryEntry | null)[] = [...entries];
    let size = bytesOf(summary) + entries.reduce((sum, entry) => sum + bytesOf(entry), 0);
    const isCut = size > limit;
    const reduce = (reductions: readonly Reduction[], from: number, to: number) => {
        for (const reduced of reductions) {
            for (let index = from; index < to && size > limit; index += 1) {
                const entry = kept[index] ?? null;
                const next = entry && reduced(entry);
                size += bytesOf(next) - bytesOf(entry);
                kept[index] = next;
            }
        }
    };
    const recent = recentFrom(entries, limit * shareForRecent);
    reduce(lessOfTools, 0, recent);
    reduce(lessOfTools, recent, kept.length);
    reduce(lessOfWords, 0, kept.length);
    const cut: HistoryEntry[] = isCut ? [{ kind: 'input', text: carriedHistoryCut }] : [];
    return [...(summary ? [summary] : []), ...cut, ...kept.filter((entry) => entry !== null)];
}

function recentFrom(entries: readonly HistoryEntry[], limit: number) {
    let size = 0;
    return (
        entries.findLastIndex((entry) => {
            size += bytesOf(entry);
            return size > limit;
        }) + 1
    );
}

function bytesOf(entry: HistoryEntry | null) {
    if (!entry) {
        return 0;
    }
    const text =
        entry.kind === 'tool' ? `${JSON.stringify(entry.input)}${entry.output}` : entry.text;
    return entryBytes + Buffer.byteLength(text);
}

function shortenOutput(longest: number) {
    return (entry: HistoryEntry) =>
        entry.kind === 'tool' ? { ...entry, output: shortened(entry.output, longest) } : entry;
}

function shortenInput(longest: number) {
    return (entry: HistoryEntry) =>
        entry.kind === 'tool' ? { ...entry, input: shortenedValue(entry.input, longest) } : entry;
}

function shortenText(longest: number) {
    return (entry: HistoryEntry) =>
        entry.kind === 'tool' ? entry : { ...entry, text: shortened(entry.text, longest) };
}

function shortenedValue(value: unknown, longest: number) {
    const parsed: unknown = JSON.parse(
        JSON.stringify(value ?? null, (_key, part: unknown) =>
            typeof part === 'string' ? shortened(part, longest) : part
        )
    );
    return parsed;
}

function shortened(text: string, longest: number) {
    return text.length > longest ? `${text.slice(0, longest)}…` : text;
}
