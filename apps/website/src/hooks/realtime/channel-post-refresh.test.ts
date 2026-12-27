import { expect, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';
import { message, page, serverId } from '../../test-support/transcript-cache-harness.ts';
import { seedChatMessageEntities } from '../servers/chat-message-entities.ts';
import { refreshPostsLinkingTo } from './channel-post-refresh.ts';

test('a renamed or deleted channel refreshes only the messages that link to it', () => {
    const queryClient = new QueryClient();
    const linkTo = (chatId: string) => [{ channelName: 'retries', chatId, messageId: 'msg_post' }];
    const linked = message('cht_captain', 1, { channelPosts: linkTo('cht_retries') });
    seedChatMessageEntities(
        queryClient,
        page([
            linked,
            message('cht_captain', 2, { channelPosts: linkTo('cht_other') }),
            message('cht_captain', 3),
        ])
    );

    const refreshed: string[] = [];
    refreshPostsLinkingTo({
        chatId: 'cht_retries',
        coalescer: { noteMessageAnnotated: ({ messageId }) => refreshed.push(messageId) },
        queryClient,
        serverId,
    });
    expect(refreshed).toEqual([linked.id]);
});
