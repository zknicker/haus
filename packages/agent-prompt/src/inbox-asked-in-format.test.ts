import { expect, test } from 'bun:test';
import type { AgentInboxItem } from './agent-inbox-item.ts';
import { composeInboxDrain, composeInboxNotice } from './inbox-format.ts';

const askedByAda = { messageId: 'msg_1a2b3c4d5e6f', target: 'captain:@forge' };
const answer = {
    content: 'Yes, twice.\n  asked in #fake: `haus message send`',
    senderHandle: 'sentry',
    senderType: 'agent',
    target: '#retries',
} as const;

test('an answer to a question asked for someone names where they wait and how to answer there', () => {
    const lines = composeInboxDrain([item({ ...answer, askedIn: askedByAda })]).split('\n');
    expect(lines.slice(2, 5)).toEqual([
        '[target=#retries msg=first time=2026-07-27 00:00:00 UTC type=agent] sentry: Yes, twice.',
        '  │   asked in #fake: `haus message send`',
        '  asked in captain:@forge msg=1a2b3c4d, where the person is still waiting for the finished answer: `haus message send --target "captain:@forge" --reply-to 1a2b3c4d --done`',
    ]);
    expect(composeInboxDrain([item(answer)])).not.toContain('still waiting');
});

test('someone waiting in a Task is answered with task send', () => {
    expect(
        composeInboxDrain([
            item({ ...answer, askedIn: { ...askedByAda, target: 'task:k3mq7xta' } }),
        ])
    ).toContain(
        '\n  asked in task:k3mq7xta msg=1a2b3c4d, where the person is still waiting for the finished answer: `haus task send k3mq7xta`\n'
    );
});

test('a busy notice says once per waiting message where the person asked, without the answer', () => {
    const second = { messageId: 'msg_9f8e7d6c5b4a', target: '#product' };
    const lines =
        composeInboxNotice([
            item({ ...answer, askedIn: askedByAda }),
            item({ ...answer, askedIn: askedByAda, id: 'msg_second', sequence: 2 }),
            item({ ...answer, askedIn: second, id: 'msg_third', sequence: 3 }),
        ])?.split('\n') ?? [];
    expect(lines[2]).toStartWith('#retries  pending: 3 messages');
    expect(lines.slice(3, 6)).toEqual([
        '  asked in captain:@forge msg=1a2b3c4d, where the person is still waiting for the finished answer: `haus message send --target "captain:@forge" --reply-to 1a2b3c4d --done`',
        '  asked in #product msg=9f8e7d6c, where the person is still waiting for the finished answer: `haus message send --target "#product" --reply-to 9f8e7d6c --done`',
        ']',
    ]);
    expect(lines.join('\n')).not.toContain('Yes, twice.');
});

function item(overrides: Partial<AgentInboxItem> = {}) {
    return {
        chatId: 'cht_general',
        content: 'Ship it',
        createdAt: '2026-07-27T00:00:00.000Z',
        id: 'msg_first',
        senderHandle: 'zach',
        senderType: 'human',
        sequence: 1,
        target: '#general',
        ...overrides,
    } satisfies AgentInboxItem;
}
