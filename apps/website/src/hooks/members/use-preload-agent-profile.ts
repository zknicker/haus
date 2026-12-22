import * as React from 'react';
import { useParams } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { serverRouteModules } from '../../routes/app/server-route-modules.ts';
import { crewTaskListInput } from '../tasks/use-captain-crew.ts';
import { preloadCaptainPanelReads } from './captain-panel-reads.ts';

export type AgentProfilePreload = 'profile' | 'record';

export function usePreloadAgentProfile(
    agentId: string | undefined,
    scope: AgentProfilePreload = 'profile'
) {
    const utils = hausTrpc.useUtils();
    const { slug = '' } = useParams();

    return React.useCallback(() => {
        serverRouteModules.agent.preload();
        const server = slug ? utils.server.bySlug.getData({ slug }) : undefined;
        if (!(agentId && server)) {
            return;
        }
        const input = { agentId, serverId: server.id };
        void utils.agent.get.prefetch(input, queryPolicy.syncedSnapshot);
        if (scope === 'record') {
            return;
        }
        void utils.agent.deliveryState.prefetch(input, queryPolicy.syncedSnapshot);
        serverRouteModules.chat.preload();
        void utils.task.list.prefetch(crewTaskListInput(server.id), queryPolicy.syncedSnapshot);
        if (server.role !== 'member') {
            void utils.reminder.list.prefetch(input, queryPolicy.syncedSnapshot);
            void utils.trigger.list.prefetch(input, queryPolicy.syncedSnapshot);
        }
    }, [agentId, scope, slug, utils]);
}

export function usePreloadAgentRecord(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const { slug = '' } = useParams();
    return React.useCallback(() => {
        serverRouteModules.agent.preload();
        const role = utils.server.bySlug.getData({ slug })?.role;
        const canOperate = role === 'owner' || role === 'admin';
        void preloadCaptainPanelReads({ agentId, canOperate, serverId, utils });
    }, [agentId, serverId, slug, utils]);
}
