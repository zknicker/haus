import type { MessageChannelPost } from '@haus/api';
import { Link, useParams } from 'react-router-dom';
import { serverChatMessageRoute } from '../servers/server-routes.ts';

export function ChannelPostLinks({ posts }: { posts: readonly MessageChannelPost[] }) {
    const { slug } = useParams();
    if (!slug) {
        return null;
    }
    return (
        <div className="channel-post-links">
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
