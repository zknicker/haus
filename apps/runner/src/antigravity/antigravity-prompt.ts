import {
    formatCutRequest,
    formatEarlierMessages,
    formatSummarized,
    type WorkRecord,
} from '@haus/agent-prompt';
import type { StandingContext, TurnRequest } from '../turn/runtime-driver.ts';
import { turnText } from '../turn/runtime-driver.ts';

const slashCommand = /(?:^|\s)\/[a-z][\w-]*(?=\s|$)/u;

export function promptParts(text: string) {
    return slashCommand.test(text)
        ? [{ resource: { mimeType: 'text/plain', text, uri: 'haus://message' }, type: 'resource' }]
        : [{ text, type: 'text' }];
}

export function openingText(
    request: Pick<TurnRequest, 'context' | 'prompt'>,
    earlier: readonly string[]
) {
    return joined(formatEarlierMessages(earlier), turnText(request));
}

export function hasStanding(text: string, context: StandingContext | undefined) {
    return standing(context).every((block) => block === null || text.includes(block));
}

export function restatedText(input: {
    readonly context: StandingContext | undefined;
    readonly done: WorkRecord | null;
    readonly earlier: readonly string[];
    readonly ofTurn: readonly string[];
}) {
    const blocks = standing(input.context).filter((block) => block !== null);
    const entries = (input.done?.leftOut ?? 0) + (input.done?.lines.length ?? 0);
    const done = entries > 0 ? input.done : null;
    const isWhole = blocks.length + input.earlier.length + input.ofTurn.length === 0;
    return isWhole && done === null
        ? null
        : joined(...blocks, formatSummarized({ ...input, done }));
}

export function cutRequestText(input: {
    readonly context: StandingContext | undefined;
    readonly done: WorkRecord;
    readonly earlier: readonly string[];
    readonly ofTurn: readonly string[];
}) {
    return joined(
        ...standing(input.context),
        formatEarlierMessages(input.earlier),
        formatCutRequest(input.ofTurn, input.done)
    );
}

function standing(context: StandingContext | undefined) {
    return [context?.current.rules ?? null, context?.current.memory ?? null];
}

function joined(...blocks: readonly (string | null)[]) {
    return blocks.filter(Boolean).join('\n\n');
}
