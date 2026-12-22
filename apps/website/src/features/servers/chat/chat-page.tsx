import { usePrefetchInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { chatMessagesQueryOptions } from '../../../hooks/servers/use-chat-messages.ts';
import { useChat } from '../../../hooks/servers/use-chat.ts';
import { useListedChat } from '../../../hooks/servers/use-chats.ts';
import { hausTrpc, type ServerDetail } from '../../../lib/haus-server.tsx';
import { useLoadedModule } from '../../../lib/loaded-module.ts';
import { serverRouteModules } from '../../../routes/app/server-route-modules.ts';
import { redirectRetiredRoute } from '../retired-routes.ts';
import { serverChatRoute, serverRoute } from '../server-routes.ts';
import { ChatPagePending } from './chat-page-pending.tsx';
import { resolveChatPageChat } from './chat-page-state.ts';
import type { ChatView } from './chat-view.tsx';
import { KeptChatViews } from './kept-chat-views.tsx';

export function ChatPage({ chatId, server }: { chatId: string; server: ServerDetail }) {
    const location = useLocation();
    const navigate = useNavigate();
    const onOpenChat = React.useCallback(
        (nextChatId: string) => navigate(serverChatRoute(server.slug, nextChatId)),
        [navigate, server.slug]
    );
    const retired = redirectRetiredRoute(location);
    if (retired) {
        return <Navigate replace to={retired} />;
    }
    return (
        <KeptChatViews
            chatId={chatId}
            renderChat={(id, active) => (
                <ChatPageView active={active} chatId={id} onOpenChat={onOpenChat} server={server} />
            )}
            serverId={server.id}
        />
    );
}

const ChatPageView = React.memo(function ChatPageView({
    active,
    chatId,
    onOpenChat,
    server,
}: {
    active: boolean;
    chatId: string;
    onOpenChat: (chatId: string) => void;
    server: ServerDetail;
}) {
    const chatQuery = useChat(server.id, chatId);
    const utils = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    usePrefetchInfiniteQuery(
        chatMessagesQueryOptions({ client: utils.client, queryClient }, server.id, chatId)
    );
    const listed = useListedChat(server.id, chatId, chatQuery.data === undefined);
    const chat = resolveChatPageChat({
        detail: chatQuery.data,
        isPending: chatQuery.isPending,
        listed,
    });
    if (!chat && chatQuery.isPending) {
        return <ChatPagePending />;
    }

    if (!chat) {
        return active ? <Navigate replace to={serverRoute(server.slug)} /> : null;
    }

    return <LoadedChatView chat={chat} onOpenChat={onOpenChat} server={server} />;
});

const LoadedChatView = React.memo(function LoadedChatView(
    props: React.ComponentProps<typeof ChatView>
) {
    const view = useLoadedModule(serverRouteModules.chat);
    return view ? <view.ChatView {...props} /> : <ChatPagePending chat={props.chat} />;
});
