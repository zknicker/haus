import { formatCutRequest, formatEarlierMessages } from '@haus/agent-prompt';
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
    return joined(formatEarlierMessages(earlier, 'ended'), turnText(request));
}

export function restatedText(context: StandingContext | undefined, messages: readonly string[]) {
    return joined(...standing(context), formatEarlierMessages(messages, 'running'));
}

export function cutRequestText(input: {
    readonly context: StandingContext | undefined;
    readonly done: readonly string[];
    readonly earlier: readonly string[];
    readonly ofTurn: readonly string[];
}) {
    return joined(
        ...standing(input.context),
        formatEarlierMessages(input.earlier, 'ended'),
        formatCutRequest(input.ofTurn, input.done)
    );
}

function standing(context: StandingContext | undefined) {
    return [context?.current.rules ?? null, context?.current.memory ?? null];
}

function joined(...blocks: readonly (string | null)[]) {
    return blocks.filter(Boolean).join('\n\n');
}
