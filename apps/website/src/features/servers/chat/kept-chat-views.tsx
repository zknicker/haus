import { QueryClientContext } from '@tanstack/react-query';
import * as React from 'react';
import { UNSAFE_LocationContext, UNSAFE_RouteContext } from 'react-router-dom';
import {
    type PanePresence,
    PanePresenceContext,
    usePanePresence,
} from '../../../hooks/desktop-panes/pane-presence.ts';
import {
    createViewShownSource,
    ViewShownContext,
} from '../../../hooks/desktop-panes/view-shown.ts';
import { ChatMessageSubscriptionContext } from '../../../hooks/servers/use-chat-message.ts';
import { subscribeChatPurges } from '../../../lib/targeted-read-coalescer.ts';
import { cn } from '../../../lib/utils.ts';
import { KeptTopbarScope } from '../../shell/shell-topbar.tsx';
import { clearPendingChatMessages } from './use-pending-messages.ts';

export function KeptChatViews({
    chatId,
    renderChat,
    serverId,
}: {
    chatId: string;
    renderChat: (chatId: string, active: boolean) => React.ReactNode;
    serverId: string;
}) {
    const kept = useKeptChatViews(chatId, serverId);
    return (
        <div className="grid min-h-0 min-w-0 flex-1 grid-cols-1 grid-rows-1">
            {kept.order.map((id) => (
                <KeptChatView active={id === chatId} key={id}>
                    {renderChat(id, id === chatId)}
                </KeptChatView>
            ))}
        </div>
    );
}

export interface KeptChatViewsState {
    order: readonly string[];
    recency: readonly string[];
    serverId: string;
}

export const keptChatViewLimit = 5;

export function keepChatView(
    kept: KeptChatViewsState | null,
    input: { chatId: string; serverId: string },
    limit = keptChatViewLimit
) {
    const { chatId, serverId } = input;
    if (!kept || kept.serverId !== serverId) {
        return { order: [chatId], recency: [chatId], serverId } satisfies KeptChatViewsState;
    }
    if (kept.recency[0] === chatId) {
        return kept;
    }
    const recency = [chatId, ...kept.recency.filter((id) => id !== chatId)].slice(0, limit);
    const order = kept.order.includes(chatId) ? kept.order : [...kept.order, chatId];
    return {
        order: order.filter((id) => recency.includes(id)),
        recency,
        serverId,
    } satisfies KeptChatViewsState;
}

function KeptChatView({ active, children }: { active: boolean; children: React.ReactNode }) {
    return (
        <KeptTopbarScope active={active}>
            <div
                aria-hidden={active ? undefined : true}
                className={cn(
                    'col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col',
                    !active && 'invisible [content-visibility:hidden]'
                )}
                data-kept-chat-view={active ? 'shown' : 'hidden'}
                inert={!active}
            >
                <HeldRoute active={active}>
                    <KeptChatPresence active={active}>{children}</KeptChatPresence>
                </HeldRoute>
            </div>
        </KeptTopbarScope>
    );
}

function KeptChatPresence({ active, children }: { active: boolean; children: React.ReactNode }) {
    const presence = usePanePresence();
    const shown = active && presence.shown;
    const value = React.useMemo<PanePresence>(
        () => (active ? presence : { ...presence, focusedPane: false, shown: false }),
        [active, presence]
    );
    const [viewShown] = React.useState(() => createViewShownSource(shown));
    React.useLayoutEffect(() => {
        viewShown.set(shown);
    }, [shown, viewShown]);
    React.useEffect(() => {
        viewShown.notify(shown);
    }, [shown, viewShown]);
    return (
        <PanePresenceContext value={value}>
            <ViewShownContext value={viewShown}>
                <ChatMessageSubscriptionContext value={shown}>
                    {children}
                </ChatMessageSubscriptionContext>
            </ViewShownContext>
        </PanePresenceContext>
    );
}

function HeldRoute({ active, children }: { active: boolean; children: React.ReactNode }) {
    const location = React.use(UNSAFE_LocationContext);
    const route = React.use(UNSAFE_RouteContext);
    const [held, setHeld] = React.useState({ location, route });
    if (active && (held.location !== location || held.route !== route)) {
        setHeld({ location, route });
    }
    const value = active ? { location, route } : held;
    return (
        <UNSAFE_LocationContext value={value.location}>
            <UNSAFE_RouteContext value={value.route}>{children}</UNSAFE_RouteContext>
        </UNSAFE_LocationContext>
    );
}

export function evictChatView(kept: KeptChatViewsState, chatId: string) {
    if (kept.recency[0] === chatId || !kept.order.includes(chatId)) {
        return kept;
    }
    return {
        ...kept,
        order: kept.order.filter((id) => id !== chatId),
        recency: kept.recency.filter((id) => id !== chatId),
    } satisfies KeptChatViewsState;
}

function useKeptChatViews(chatId: string, serverId: string) {
    const [kept, setKept] = React.useState<KeptChatViewsState>(() =>
        keepChatView(null, { chatId, serverId })
    );
    const next = keepChatView(kept, { chatId, serverId });
    if (next !== kept) {
        setKept(next);
    }
    const queryClient = React.use(QueryClientContext);
    React.useEffect(
        () =>
            queryClient
                ? subscribeChatPurges(queryClient, (scope) => {
                      clearPendingChatMessages(scope.chatId);
                      setKept((current) =>
                          current.serverId === scope.serverId
                              ? evictChatView(current, scope.chatId)
                              : current
                      );
                  })
                : undefined,
        [queryClient]
    );
    return next;
}
