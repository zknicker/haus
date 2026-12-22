import type { WebhookTrigger } from '@haus/api';

export function testWebhookTrigger(title: string) {
    const at = '2026-12-01T12:00:00.000Z';
    return {
        anchorChatId: 'cht_1',
        anchorMessageId: null,
        createdAt: at,
        createdByHandle: 'zach',
        createdByUserId: 'usr_1',
        disabledAt: null,
        fireCount: 0,
        id: `trg_${title}`,
        instruction: null,
        kind: 'webhook',
        lastFiredAt: null,
        ownerAgentId: 'agt_1',
        ownerHandle: 'tiny',
        status: 'armed',
        title,
        updatedAt: at,
        url: 'https://haus.example/hooks/1',
        version: 1,
    } satisfies WebhookTrigger;
}
