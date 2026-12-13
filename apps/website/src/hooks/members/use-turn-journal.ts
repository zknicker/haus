import { onlineManager } from '@tanstack/react-query';
import * as React from 'react';
import {
    shouldRequestExecutionJournal,
    type TurnDetailAccess,
} from '../../features/members/agent-profile/agent-activity-model.ts';
import { hausTrpc, useHausServerConnectionState } from '../../lib/haus-server.tsx';
import { useAgentActivityListener } from '../agents/use-current-agent-activity.tsx';
import { useSubscriptionRestart } from '../realtime/use-subscription-restart.ts';
import {
    createTurnJournalRelay,
    emptyTurnJournal,
    type TurnJournalSnapshot,
} from './turn-journal-relay.ts';

export function useTurnJournal(input: {
    access: TurnDetailAccess;
    agentId: string | null;
    enabled: boolean;
    live: boolean;
    runId: string | null;
    serverId: string;
}) {
    const { access, agentId, enabled, live, runId, serverId } = input;
    const utils = hausTrpc.useUtils();
    const allowed =
        shouldRequestExecutionJournal({ access, open: enabled, runId }) && Boolean(agentId);
    const scope = JSON.stringify([serverId, agentId, runId, allowed]);
    const [state, setState] = React.useState({ scope, snapshot: emptyTurnJournal });
    const relay = React.useRef<ReturnType<typeof createTurnJournalRelay> | null>(null);

    React.useEffect(() => {
        setState({ scope, snapshot: emptyTurnJournal });
        if (!(allowed && agentId && runId)) {
            return;
        }
        const current = createTurnJournalRelay({
            isVisible: () => document.visibilityState === 'visible',
            read: () => utils.client.agent.executionJournal.query({ agentId, runId, serverId }),
            runId,
            publish: (snapshot) => setState({ scope, snapshot }),
        });
        relay.current = current;
        void current.refresh();
        return () => {
            current.dispose();
            relay.current = null;
        };
    }, [agentId, allowed, runId, scope, serverId, utils]);

    React.useEffect(() => {
        if (allowed && !live) {
            void relay.current?.refresh();
        }
    }, [allowed, live]);

    const restart = useSubscriptionRestart('agent.onExecutionJournal', serverId, undefined, scope);
    const { reset } = hausTrpc.agent.onExecutionJournal.useSubscription(
        { agentId: agentId ?? '', runId: runId ?? '', serverId },
        {
            enabled: allowed && live && Boolean(agentId && runId) && restart.open,
            onComplete: () => restart.completed(reset),
            onData: () => void relay.current?.changed(),
            onError: (error) => restart.failed(error, reset),
            onStarted: () => {
                restart.started();
                void relay.current?.refresh();
            },
        }
    );
    React.useEffect(() => {
        const onVisibility = () => void relay.current?.shown();
        document.addEventListener('visibilitychange', onVisibility);
        return () => document.removeEventListener('visibilitychange', onVisibility);
    }, []);

    useAgentActivityListener((event) => {
        if (allowed && event.agentId === agentId && event.runId === runId) {
            void relay.current?.refresh();
        }
    });

    const connection = useHausServerConnectionState();
    const previousConnection = React.useRef(connection);
    React.useEffect(() => {
        const previous = previousConnection.current;
        previousConnection.current = connection;
        if (allowed && connection === 'connected' && previous === 'reconnecting') {
            void relay.current?.refresh();
        }
    }, [allowed, connection]);
    React.useEffect(() => {
        if (!allowed) {
            return;
        }
        return onlineManager.subscribe((online) => {
            if (online) {
                void relay.current?.refresh();
            }
        });
    }, [allowed]);

    return (
        allowed && state.scope === scope ? state.snapshot : emptyTurnJournal
    ) satisfies TurnJournalSnapshot;
}
