import type { AgentTurnCutAttention } from '@haus/api';

const events = { restart: 'restarted', update: 'updated' } as const;

export function composeTurnCutInput({ cause }: AgentTurnCutAttention) {
    return [
        `[turn cut · Haus ${events[cause]}]`,
        `Haus ${events[cause]} while your last turn was running, so that turn ended partway and this one continues it. Nobody stopped it.`,
        'Every call that shows a result in this conversation already ran, messages included, and Haus does not run it again. A call the cut caught without a result may read as declined; nobody declined it, and it may have taken effect fully, partly or not at all.',
    ].join('\n');
}
