import type { AgentInboxItem, HausAgentMessage } from '@haus/api';

const systemSources = new Set([
    'agent_rename',
    'delivery_problem',
    'claim_assignment',
    'trigger_problem',
    'image_generation_failed',
]);

export function inboxSender(input: {
    attention: boolean;
    message?: HausAgentMessage;
    source: string;
    target: string;
}) {
    if (input.attention) {
        return { senderHandle: 'haus', senderType: 'system' } satisfies Pick<
            AgentInboxItem,
            'senderHandle' | 'senderType'
        >;
    }
    if (input.source === 'human') {
        const senderHandle = input.message?.sender.handle;
        if (!senderHandle) {
            throw new Error('A human delivery sender does not have an active Server handle.');
        }
        return { senderHandle, senderType: 'human' } satisfies Pick<
            AgentInboxItem,
            'senderHandle' | 'senderType'
        >;
    }
    const agentHandle = input.source.startsWith('agent:')
        ? input.source.slice('agent:'.length)
        : null;
    const senderHandle = agentHandle ?? (systemSources.has(input.source) ? 'haus' : input.source);
    if (!senderHandle) {
        throw new Error('A human delivery sender does not have an active Server handle.');
    }
    return {
        senderHandle,
        senderType: input.source === 'trigger' ? 'trigger' : agentHandle ? 'agent' : 'system',
    } satisfies Pick<AgentInboxItem, 'senderHandle' | 'senderType'>;
}
