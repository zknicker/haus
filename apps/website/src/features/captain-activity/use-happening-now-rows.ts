import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { useOptionalCurrentAgentActivity } from '../../hooks/agents/use-current-agent-activity.tsx';
import { useOpenCaptain } from '../../hooks/agents/use-open-captain.ts';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useAgentLifecycle } from '../servers/agent-lifecycle.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { happeningNowAgentRows } from './captain-activity.ts';
import { type HappeningNowRow, toHappeningNowRows } from './happening-now-rows.ts';

export function useHappeningNowRows() {
    const { server } = useServerContext();
    const currentActivity = useOptionalCurrentAgentActivity();
    const lifecycles = useAgentLifecycle();
    const agents = useAgents(server.id);
    const activities = currentActivity?.activities ?? emptyActivities;
    const now = useRelativeNow(activities.length ? 1000 : 60_000);
    const settled = currentActivity?.isSnapshotReady === true;
    const rows = React.useMemo(
        () =>
            toHappeningNowRows(
                happeningNowAgentRows(activities, lifecycles, agents.data ?? [], now)
            ),
        [activities, agents.data, lifecycles, now]
    );

    return (settled ? rows : null) satisfies HappeningNowRow[] | null;
}

export function useOpenHappeningNowRow() {
    const openAgentProfile = useOpenCaptain();
    return ((row) => openAgentProfile(row.id)) satisfies (row: HappeningNowRow) => void;
}

const emptyActivities: Parameters<typeof happeningNowAgentRows>[0] = [];
