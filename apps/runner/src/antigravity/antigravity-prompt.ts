import { formatEarlierMessages } from '@haus/agent-prompt';
import type { StandingContext, TurnRequest } from '../turn/runtime-driver.ts';
import { turnText } from '../turn/runtime-driver.ts';

const slashCommand = /(?:^|\s)\/[a-z][\w-]*(?=\s|$)/u;

export function promptParts(text: string) {
    return slashCommand.test(text)
        ? [{ resource: { mimeType: 'text/plain', text, uri: 'haus://message' }, type: 'resource' }]
        : [{ text, type: 'text' }];
}

export function openingPrompt(
    request: Pick<TurnRequest, 'context' | 'prompt'>,
    earlier: readonly string[]
) {
    return promptParts(joined(formatEarlierMessages(earlier), turnText(request)));
}

export function restated(context: StandingContext | undefined, earlier: readonly string[]) {
    const { memory = null, rules = null } = context?.current ?? {};
    return promptParts(joined(rules, memory, formatEarlierMessages(earlier)));
}

function joined(...blocks: readonly (string | null)[]) {
    return blocks.filter(Boolean).join('\n\n');
}
