import type { MessageChannelPost } from '@haus/api';
import { ArrowTurnDownIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { serverChatMessageRoute } from '../servers/server-routes.ts';

export function SentMessageLinks({ posts }: { posts: readonly MessageChannelPost[] }) {
    const { slug } = useParams();
    if (!slug) {
        return null;
    }
    return (
        <div className="sent-message-links">
            {firstPostPerChat(posts).map(({ captainAgentId, channelName, chatId, messageId }) => (
                <Link
                    aria-label={`Sent to ${channelName}`}
                    className="text-muted hover:text-foreground inline-flex min-w-0 items-center gap-1"
                    key={chatId}
                    to={serverChatMessageRoute(slug, chatId, messageId)}
                >
                    <Icon
                        aria-hidden
                        className="-scale-y-100 rotate-90"
                        icon={ArrowTurnDownIcon}
                        size={12}
                    />
                    <span className="truncate">
                        {captainAgentId ? channelName : `#${channelName}`}
                    </span>
                </Link>
            ))}
        </div>
    );
}

function firstPostPerChat(posts: readonly MessageChannelPost[]) {
    return posts.filter(
        ({ chatId }, index) => posts.findIndex((post) => post.chatId === chatId) === index
    );
}
