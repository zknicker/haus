import type { MessageChannelPost } from '@haus/api';
import { Link, useParams } from 'react-router-dom';
import { serverChatMessageRoute } from '../servers/server-routes.ts';

export function ChannelPostLinks({ posts }: { posts: readonly MessageChannelPost[] }) {
    const { slug } = useParams();
    if (!slug) {
        return null;
    }
    return (
        <div className="flex max-w-full flex-wrap gap-x-2 text-xs">
            {firstPostPerChannel(posts).map(({ channelName, chatId, messageId }) => (
                <Link
                    className="text-muted hover:text-foreground truncate"
                    key={chatId}
                    to={serverChatMessageRoute(slug, chatId, messageId)}
                >
                    #{channelName}
                </Link>
            ))}
        </div>
    );
}

function firstPostPerChannel(posts: readonly MessageChannelPost[]) {
    return posts.filter(
        ({ chatId }, index) => posts.findIndex((post) => post.chatId === chatId) === index
    );
}
