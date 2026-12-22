import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useHausSessionRefresh } from '../../lib/haus-session-context.ts';
import { useTargetedReadCoalescer } from '../../lib/targeted-read-coalescer.ts';
import { useServerLoss, useServerStreamsOpen } from '../servers/server-loss.ts';
import { applyChatDeletion } from './chat-deletion.ts';
import { createSubscriptionRestart, type SubscriptionRestart } from './subscription-restart.ts';

export interface StreamRestart {
    completed: (reset: () => void) => void;
    failed: (error: unknown, reset: () => void) => void;
    open: boolean;
    started: () => void;
}

export function useSubscriptionRestart(
    stream: string,
    serverId: string | undefined,
    recover?: () => void,
    key: string | undefined = serverId,
    chatId?: string
) {
    const coalescer = useTargetedReadCoalescer();
    const queryClient = useQueryClient();
    const loseServer = useServerLoss();
    const refreshSession = useHausSessionRefresh();
    const open = useServerStreamsOpen(serverId);
    const latest = React.useRef({ chatId, loseServer, recover, refreshSession, serverId });
    React.useLayoutEffect(() => {
        latest.current = { chatId, loseServer, recover, refreshSession, serverId };
    });
    const [restart] = React.useState<SubscriptionRestart>(() =>
        createSubscriptionRestart({
            cancel: (handle) => clearTimeout(handle),
            onChatMissing: () => {
                const missing = latest.current;
                if (missing.serverId !== undefined && missing.chatId !== undefined) {
                    applyChatDeletion({
                        chatId: missing.chatId,
                        coalescer,
                        queryClient,
                        serverId: missing.serverId,
                    });
                }
            },
            onMembershipLost: () => {
                const lost = latest.current.serverId;
                if (lost !== undefined) {
                    latest.current.loseServer(lost);
                }
            },
            refreshSession: () => latest.current.refreshSession(),
            report: (message, error) => console.warn(message, error ?? ''),
            schedule: (run, delayMs) => setTimeout(run, delayMs),
            stream,
        })
    );

    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `key` is the trigger; a new input owns no pending restart.
    React.useEffect(() => restart.dispose, [key, restart]);
    const unsubscribing = React.useRef(false);
    React.useEffect(() => {
        unsubscribing.current = false;
        return () => {
            unsubscribing.current = true;
        };
    });

    return React.useMemo<StreamRestart>(
        () => ({
            completed: (reset) => {
                if (!unsubscribing.current) {
                    restart.completed(reset);
                }
            },
            failed: (error, reset) => restart.failed(error, reset),
            open,
            started: () => {
                restart.started();
                const { recover, serverId: startedServerId } = latest.current;
                if (recover && startedServerId !== undefined) {
                    coalescer.reconcileStart({ serverId: startedServerId, stream }, recover);
                }
            },
        }),
        [coalescer, open, restart, stream]
    );
}
