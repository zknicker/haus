import type { Agent } from '@haus/api';
import { useIssueList } from '../../../hooks/issues/use-issue-list.ts';
import { captainIssueFilters } from '../../../hooks/members/captain-panel-reads.ts';
import { useClaims } from '../../../hooks/servers/use-claims.ts';
import { useTaskList } from '../../../hooks/tasks/use-task-list.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { useReadsLanded } from '../../../lib/use-reads-landed.ts';
import { canRunAgentActions } from '../../members/agent-profile/agent-actions-model.ts';
import { AgentRuntimeIssue } from '../../members/agent-runtime-issue.tsx';
import type { AgentPanelView } from '../agent-panel-model.ts';
import { CaptainBlocked } from './captain-blocked.tsx';
import { CaptainCrew } from './captain-crew.tsx';
import { CaptainDrive } from './captain-drive.tsx';
import { CaptainHeader } from './captain-header.tsx';
import { CaptainSetup } from './captain-setup.tsx';

export function CaptainOverview({
    agent,
    onView,
    server,
}: {
    agent: Agent;
    onView: (view: AgentPanelView) => void;
    server: ServerDetail;
}) {
    const landed = useOverviewReadsLanded(server.id, agent.id);
    return (
        <div className="flex min-w-0 flex-col gap-3">
            <CaptainHeader agent={agent} server={server} />
            <AgentRuntimeIssue agent={agent} canRestart={canRunAgentActions(server.role)} />
            {landed ? (
                <>
                    <CaptainBlocked
                        agent={agent}
                        onOpenIssue={(issue) => onView({ drill: null, issue, tab: 'overview' })}
                        server={server}
                    />
                    <CaptainCrew agent={agent} server={server} />
                    <CaptainSetup
                        agent={agent}
                        onOpen={(drill) => onView({ drill, tab: 'overview' })}
                        server={server}
                    />
                    <CaptainDrive agent={agent} server={server} />
                </>
            ) : null}
        </div>
    );
}

function useOverviewReadsLanded(serverId: string, agentId: string) {
    const filters = captainIssueFilters(agentId);
    return useReadsLanded(
        useClaims(serverId),
        useTaskList(serverId, {}),
        useIssueList(serverId, filters.assigned),
        useIssueList(serverId, filters.filed)
    );
}
