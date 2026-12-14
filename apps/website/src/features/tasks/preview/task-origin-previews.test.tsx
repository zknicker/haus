import { expect, test } from 'bun:test';
import type { TaskPreview } from '@haus/api';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { TaskOriginPreviews } from './task-origin-previews.tsx';

test('chat tasks stay compact and announce archived work and unread replies', () => {
    const markup = renderWithTrpc(
        <MemoryRouter>
            <TaskOriginPreviews
                previews={[
                    preview,
                    {
                        ...preview,
                        taskId: 'task_2',
                        shortId: 'q3mq7xta',
                        title: 'Review',
                        archivedAt: '2026-11-05T10:00:00Z',
                        unreadCount: 2,
                        messageCount: 3,
                    },
                ]}
                serverId="srv_1"
            />
        </MemoryRouter>
    );
    expect(markup).toContain('Open task Audit tokens, Active');
    expect(markup).toContain('Open task Review, Archived, 2 new');
    expect(markup).not.toContain('subtasks');
});

const preview = {
    agentId: null,
    archivedAt: null,
    chatId: 'chat_task',
    followed: false,
    messageCount: 0,
    model: null,
    originMessageId: 'msg_origin',
    recentMessages: [],
    shortId: 'k3mq7xta',
    taskId: 'task_1',
    title: 'Audit tokens',
    unreadCount: 0,
} satisfies TaskPreview;
