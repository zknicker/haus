import { describe, expect, test } from 'bun:test';
import type { Decision } from '@haus/api';
import { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { renderWithTrpc } from '../../test-support/trpc-test-provider.tsx';
import { MessageDecision } from './message-decision.tsx';
import { ResolvedDecision } from './resolved-decision.tsx';

const serverId = 'srv_1';
const zach = 'usr_zach';
const ada = 'usr_ada';

const open: Decision = {
    addresseeUserId: zach,
    askerAgentId: 'agt_blippy',
    chatId: 'cht_shop',
    createdAt: '2026-12-02T10:02:00.000Z',
    dueAt: null,
    evidence: 'Your five best sellers qualify, and it added 30% last year.',
    id: 'dcs_1',
    messageId: 'msg_decision',
    options: ['Enroll all five', 'Top two only', 'Skip this year'],
    question: 'Join Etsy Cyber Specials before midnight?',
    recommendedIndex: 1,
    status: 'open',
};

function render(decision: Decision, viewerUserId: string) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(getQueryKey(hausTrpc.member.list, { serverId }, 'query'), {
        members: [member(zach, 'Zach'), member(ada, 'Ada')],
        viewerUserId,
    });
    queryClient.setQueryData(getQueryKey(hausTrpc.agent.list, { serverId }, 'query'), [
        { avatarUrl: null, displayName: 'Blippy', handle: 'blippy', id: 'agt_blippy' },
    ]);
    return renderWithTrpc(
        <MessageDecision
            decision={decision}
            media={null}
            serverId={serverId}
            viewerUserId={viewerUserId}
        />,
        queryClient
    );
}

describe('MessageDecision', () => {
    test('the addressee gets option rows and Something else', () => {
        const html = render(open, zach);
        expect(html).toContain('Join Etsy Cyber Specials before midnight?');
        expect(html).toContain('role="listbox"');
        expect(html).toContain('Top two only');
        expect(html).toContain('Something else');
        expect(html).toContain('For Zach');
        expect(html).toContain('Waiting for your answer');
    });

    test('anyone else reads it without a way to answer', () => {
        const html = render(open, ada);
        expect(html).not.toContain('role="listbox"');
        expect(html).not.toContain('Something else');
        expect(html).toContain('Enroll all five');
        expect(html).toContain('Waiting for Zach');
    });

    test('options are numbered 1–4, the keys the Inbox answers with', () => {
        const keys = [...render(open, ada).matchAll(/class="kbd__content"[^>]*>([^<]*)</g)].map(
            (match) => match[1]
        );
        expect(keys).toEqual(['1', '2', '3']);
    });

    test('an answered Decision collapses to its chosen option', () => {
        const html = render(
            {
                ...open,
                answerMessageId: 'msg_answer',
                answerOptionIndex: 0,
                closedAt: '2026-12-02T10:06:00.000Z',
                status: 'answered',
            },
            ada
        );
        expect(html).toContain('Zach answered: Enroll all five');
        expect(html).not.toContain('Top two only');
    });

    test('withdrawn and closed Decisions name why', () => {
        const closedAt = '2026-12-02T10:20:00.000Z';
        expect(render({ ...open, closedAt, status: 'withdrawn' }, zach)).toContain(
            'Withdrawn by Blippy'
        );
        expect(
            render({ ...open, closeReason: 'addressee_left', closedAt, status: 'closed' }, ada)
        ).toContain('Closed: Zach left');
    });
});

describe('ResolvedDecision', () => {
    const answered: Decision = {
        ...open,
        answerMessageId: 'msg_answer',
        answerOptionIndex: 1,
        closedAt: '2026-12-02T10:06:00.000Z',
        status: 'answered',
    };
    const props = {
        answer: 'Top two only',
        byline: 'Answered by Zach',
        decision: answered,
        label: 'Decision: Zach answered: Top two only',
    } as const;

    test('reads as a message: the question, the answer, and who answered, no card', () => {
        const html = renderWithTrpc(<ResolvedDecision {...props} />);
        expect(html).toContain('Join Etsy Cyber Specials before midnight?');
        expect(html).toContain('Top two only · Answered by Zach');
        expect(html).not.toContain('Enroll all five');
        expect(html).not.toContain('decision-surface');
        expect(html).not.toContain('decision-card');
    });
});

function member(userId: string, displayName: string) {
    return {
        avatarUrl: null,
        description: null,
        displayName,
        email: null,
        handle: displayName.toLowerCase(),
        joinedAt: '2026-01-01T00:00:00.000Z',
        role: 'member',
        timezone: null,
        userId,
    };
}
