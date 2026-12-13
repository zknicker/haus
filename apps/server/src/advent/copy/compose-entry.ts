import { type AdventEntry, adventDoorCount } from '@haus/api';
import type {
    AdventCountedFact,
    AdventFactStat,
    AdventFactStats,
    AdventRecapCounts,
} from '../fact-stats.ts';
import { agentCopy } from './agent-copy.ts';
import type { FactCopy, FactCopyBook } from './fact-copy.ts';
import { compactTokens, count, hour } from './format.ts';
import { b, type Line, line, pickVariant } from './line.ts';
import { rhythmCopy } from './rhythm-copy.ts';
import { roomCopy } from './room-copy.ts';

export const factCopy: FactCopyBook = { ...rhythmCopy, ...roomCopy, ...agentCopy };

export function composeFactEntry<F extends AdventCountedFact>(input: {
    day: number;
    fact: F;
    seed: string;
    stat: AdventFactStat<F>;
}) {
    const copy = factCopy[input.fact] as FactCopy<F>;
    const choices = input.stat === null ? copy.empty : copy.lines(input.stat);
    return {
        day: input.day,
        fact: input.fact,
        kind: 'fact',
        line: [...pickVariant(choices, input.seed)],
        title: copy.title,
    } satisfies AdventEntry;
}

export interface AdventRecapStats {
    agents: AdventFactStats['agents-at-table'] | null;
    busiestHour: AdventFactStats['busiest-hour'] | null;
    counts: AdventRecapCounts;
    loudest: AdventFactStats['loudest-channel'] | null;
    messages: AdventFactStats['messages-sent'] | null;
    tasks: AdventFactStats['tasks-closed'] | null;
    thanked: AdventFactStats['most-thanked-agent'] | null;
    tokens: AdventFactStats['tokens-used'] | null;
}

export function composeRecapEntry(stats: AdventRecapStats, seed: string) {
    const tiles: { label: string; value: string }[] = [];
    const add = (label: string, value: string | null) => {
        if (value !== null) {
            tiles.push({ label, value });
        }
    };
    add('Messages', stats.messages ? count(stats.messages.count) : null);
    add('Chats', positive(stats.counts.chats));
    add('Conversations', positive(stats.counts.conversations));
    add('Agents', stats.agents ? count(stats.agents.count) : null);
    add('Tasks closed', stats.tasks ? count(stats.tasks.count) : null);
    add('Tokens', stats.tokens ? compactTokens(stats.tokens.tokens) : null);
    add('Busiest hour', stats.busiestHour ? hour(stats.busiestHour.hour) : null);
    add('Most thanked', stats.thanked?.name ?? null);
    return {
        closing: [...pickVariant(closingLines(stats.loudest?.name ?? null), seed)],
        day: adventDoorCount,
        fact: 'recap',
        kind: 'recap',
        stats: tiles.length > 0 ? tiles : [{ label: 'Messages', value: '0' }],
        title: 'Your year in Haus',
    } satisfies AdventEntry;
}

function closingLines(loudest: string | null) {
    if (!loudest) {
        return [
            line('A quiet year by the fire. Same time next year?'),
            line("Quiet year, warm hearth. We'll keep your chair."),
        ] satisfies readonly Line[];
    }
    return [
        line('Most of it happened in ', b(loudest), '. Same time next year?'),
        line(b(loudest), ' was the heart of it. Save us a seat there next year.'),
    ] satisfies readonly Line[];
}

function positive(value: number) {
    return value > 0 ? count(value) : null;
}
