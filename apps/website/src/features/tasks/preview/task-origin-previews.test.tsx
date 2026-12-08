import { expect, test } from 'bun:test';
import type { TaskPreview } from '@haus/api';
import { MemoryRouter } from 'react-router-dom';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { underBubbleColumnClassName } from '../../chats/message/under-bubble.ts';
import { TaskOriginPreviews } from './task-origin-previews.tsx';

test('Task previews follow the side of the message they hang under', () => {
    const markup = renderWithTrpc(
        <MemoryRouter>
            <TaskOriginPreviews previews={[preview]} serverId="srv_1" />
        </MemoryRouter>
    );

    expect(markup).toContain(
        `class="${underBubbleColumnClassName}" data-slot="task-origin-previews"`
    );
    expect(underBubbleColumnClassName).toContain('group-data-[side=end]/turn:items-end');
    expect(markup).toContain('max-w-(--chat-card-width)');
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
    shortId: 'T-1',
    taskId: 'task_1',
    title: 'Audit tokens',
    unreadCount: 0,
} satisfies TaskPreview;
