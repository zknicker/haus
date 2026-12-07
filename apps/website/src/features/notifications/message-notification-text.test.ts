import { expect, test } from 'bun:test';
import type { Chat, ChatMessage, Decision } from '@haus/api';
import { humanDirectory } from '../servers/human-identity.ts';
import { messageNotificationText } from './message-notification-text.ts';

const names = {
    agents: [],
    chats: [{ id: 'cht_product', name: 'product' } as Chat],
    humans: humanDirectory([]),
};
const message = {
    author: {
        agentId: 'agt_orbit',
        kind: 'agent' as const,
        profile: { avatarUrl: null, deleted: false, description: null, displayName: 'Orbit' },
    },
    body: { kind: 'text' },
    content: 'Should I   run\nit?',
} satisfies Pick<ChatMessage, 'author' | 'body' | 'content'>;
const viewerUserId = 'usr_zach';

test('a DM names only its author and opens the DM', () => {
    expect(
        messageNotificationText({
            chatId: 'cht_dm',
            message,
            names,
            reason: 'dm',
            slug: 'hq',
            viewerUserId,
        })
    ).toEqual({ body: 'Should I run it?', path: '/s/hq/chats/cht_dm', title: 'Orbit' });
});

test('a Channel message names the Channel and opens it', () => {
    expect(
        messageNotificationText({
            chatId: 'cht_product',
            message,
            names,
            reason: 'mention',
            slug: 'hq',
            viewerUserId,
        })
    ).toMatchObject({ path: '/s/hq/chats/cht_product', title: 'Orbit in #product' });
});

test('an open Decision asked of the reader opens the Inbox on it', () => {
    const asked = (decision: Decision) =>
        messageNotificationText({
            chatId: 'cht_product',
            message: { ...message, body: { decision, kind: 'decision' } },
            names,
            reason: 'mention',
            slug: 'hq',
            viewerUserId,
        }).path;
    expect(asked(openDecision)).toBe('/s/hq/inbox?d=dcs_1234567890abcdef');
    expect(asked({ ...openDecision, addresseeUserId: 'usr_ada' })).toBe('/s/hq/chats/cht_product');
    expect(
        asked({ ...openDecision, closedAt: '2026-12-02T10:00:00.000Z', status: 'withdrawn' })
    ).toBe('/s/hq/chats/cht_product');
});

const openDecision: Decision = {
    addresseeUserId: viewerUserId,
    askerAgentId: 'agt_orbit',
    chatId: 'cht_product',
    createdAt: '2026-12-02T09:00:00.000Z',
    dueAt: null,
    evidence: 'ROAS fell after the change.',
    id: 'dcs_1234567890abcdef',
    messageId: 'msg_decision',
    options: ['Roll back', 'Hold'],
    question: 'Roll back the price?',
    recommendedIndex: 0,
    status: 'open',
};
