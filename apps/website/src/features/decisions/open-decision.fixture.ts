import type { OpenDecision } from '@haus/api';

export const fixtureServerId = 'srv_1';

export function openDecisionFixture(id: string, createdAt: string, question: string) {
    const options = id === 'dcs_a' ? ['Merge it', 'Show me first'] : ['Raise', 'Keep it'];
    return {
        decision: {
            addresseeUserId: 'usr_zach',
            askerAgentId: 'agt_blippy',
            chatId: 'cht_1',
            createdAt,
            dueAt: null,
            evidence: 'Evidence.',
            id,
            messageId: `msg_${id}`,
            options,
            question,
            recommendedIndex: 0,
            status: 'open',
        },
        message: {
            attachments: [],
            author: { agentId: 'agt_blippy', kind: 'agent' },
            body: { kind: 'text' },
            channelPosts: [],
            chatId: 'cht_1',
            content: question,
            createdAt,
            driveCitations: [],
            id: `msg_${id}`,
            imageGenerations: [],
            nonce: `nonce_${id}`,
            reactions: [],
            reply: null,
            runId: null,
            sequence: 1,
            serverId: fixtureServerId,
            sessionGeneration: null,
            taskLinks: [],
        },
        source: { chatId: 'cht_1', kind: 'channel', name: 'shop' },
    } satisfies OpenDecision;
}
