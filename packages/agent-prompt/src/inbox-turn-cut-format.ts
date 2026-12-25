import type { AgentTurnCutAttention } from '@haus/api';

const events = { restart: 'restarted', update: 'updated' } as const;

const kept =
    'A call the cut caught may read as declined or aborted; nobody declined or aborted it, and it may have taken effect fully, partly or not at all. Every other call that shows a result in this conversation already ran, messages included, and Haus does not run it again.';
const gone =
    'This session is new and does not hold that turn’s calls. They may have taken effect all the same, messages included, so the chat and the files can be further along than you remember.';

export function composeTurnCutInput(
    { cause }: AgentTurnCutAttention,
    { isColdStart }: { readonly isColdStart: boolean }
) {
    return [
        `[turn cut · Haus ${events[cause]}]`,
        `Haus ${events[cause]} while your last turn was running, so that turn ended partway and this one continues it. Nobody stopped it.`,
        isColdStart ? gone : kept,
    ].join('\n');
}
