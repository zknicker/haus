import { expect, test } from 'bun:test';
import type { AgentActivityHistoryPage } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import {
    agentActivityHistoryInput,
    useAgentActivityHistory,
} from './use-agent-activity-history.ts';
import { useAgentActivityPreview } from './use-agent-activity-preview.ts';
import { agentTurnsInput, useAgentTurns } from './use-agent-turns.ts';

installRealtimeTestDom();

const serverId = 'srv_one';
const agentId = 'agt_ada';
const emptyPage: AgentActivityHistoryPage = { events: [], nextBefore: null, runTriggers: [] };

test('a profile mounted on a cache another surface just filled reads and subscribes to nothing', async () => {
    const { harness, mounted } = await mountCallHook(
        () => {
            useAgentActivityHistory(serverId, agentId);
            useAgentTurns(serverId, agentId);
            useAgentActivityPreview(serverId, agentId);
            return true;
        },
        () => null,
        (queryClient) => {
            queryClient.setQueryData(
                getQueryKey(
                    hausTrpc.agent.activityHistory,
                    agentActivityHistoryInput(serverId, agentId),
                    'query'
                ),
                emptyPage
            );
            queryClient.setQueryData(
                getQueryKey(
                    hausTrpc.agent.activityHistory,
                    { agentId, limit: 5, serverId },
                    'query'
                ),
                emptyPage
            );
            queryClient.setQueryData(
                getQueryKey(hausTrpc.agent.turns, agentTurnsInput(serverId, agentId), 'query'),
                []
            );
        }
    );
    await harness.act(async () => {
        await Promise.resolve();
    });

    expect(harness.calls).toEqual([]);
    await mounted.unmount();
});
