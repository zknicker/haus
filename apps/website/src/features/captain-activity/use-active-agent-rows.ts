import type { Agent } from '@haus/api';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { useOptionalCurrentAgentActivity } from '../../hooks/agents/use-current-agent-activity.tsx';
import { useOpenCaptain } from '../../hooks/agents/use-open-captain.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useUsage } from '../../hooks/servers/use-usage.ts';
import { useAgentLifecycle } from '../servers/agent-lifecycle.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { serverChatRoute } from '../servers/server-routes.ts';
import { summarizeAgentTokenUsage } from '../stats/agent-usage-summary.ts';
import { activeAgentHistoryDays, rankActiveAgents, toActiveAgent } from './active-agents.ts';
import { currentAgentActivityLabels } from './captain-activity.ts';

export function useActiveAgentRows() {
    const { server } = useServerContext();
    const agents = useAgents(server.id);
    const usage = useUsage(server.id);
    const currentActivity = useOptionalCurrentAgentActivity();
    const lifecycles = useAgentLifecycle();
    const today = new Date(useRelativeNow(60_000)).toISOString().slice(0, 10);
    const activities = currentActivity?.activities ?? emptyActivities;
    const labels = React.useMemo(
        () => currentAgentActivityLabels(activities, lifecycles),
        [activities, lifecycles]
    );
    const tokenUsage = usage.data?.tokenUsage;
    const weeks = React.useMemo(() => {
        if (!(agents.data && tokenUsage)) {
            return null;
        }
        const asOf = new Date(`${today}T00:00:00.000Z`);
        return agents.data.map((agent) => ({
            agent,
            usage: summarizeAgentTokenUsage(tokenUsage, agent.id, activeAgentHistoryDays, asOf),
        }));
    }, [agents.data, today, tokenUsage]);

    return React.useMemo(
        () =>
            weeks === null
                ? null
                : rankActiveAgents(
                      weeks.map((week) =>
                          toActiveAgent(week.agent, week.usage, labels.get(week.agent.id) ?? null)
                      )
                  ),
        [labels, weeks]
    );
}

export function useOpenActiveAgent() {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const openAgentProfile = useOpenCaptain();
    return ((agent) => {
        if (agent.captainChatId) {
            navigate(serverChatRoute(server.slug, agent.captainChatId));
            return;
        }
        openAgentProfile(agent.id);
    }) satisfies (agent: Agent) => void;
}

const emptyActivities: Parameters<typeof currentAgentActivityLabels>[0] = [];
