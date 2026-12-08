import type { AgentCurrentActivity } from '@haus/api';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { useOptionalCurrentAgentActivity } from '../../hooks/agents/use-current-agent-activity.tsx';
import { useAgentActivityPreview } from '../../hooks/members/use-agent-activity-preview.ts';
import { useAgentTurns } from '../../hooks/members/use-agent-turns.ts';
import { agentHoverTurnRead } from '../../hooks/members/use-preload-agent-hover-card.ts';
import { formatHoverLiveLine, selectHoverLogLines } from './agent-hover-activity-model.ts';
import { formatAgentDelegationSummary } from './agent-hover-delegations.ts';
import { AgentHoverTurn, HoverLogRow, HoverTimedRow } from './agent-hover-rows.tsx';
import { groupAgentActivityTurns } from './agent-profile/agent-activity-turns.ts';
import { collapseRecentActivity } from './agent-profile/recent-activity-rows.ts';
import { useRunTitle, useTurnRowTitles } from './agent-profile/use-turn-row-titles.ts';

const recentTurnRows = 2;

export function AgentHoverActivity({ agentId, serverId }: { agentId: string; serverId: string }) {
    const context = useOptionalCurrentAgentActivity();
    const current =
        context?.serverId === serverId
            ? context.activities.find((activity) => activity.agentId === agentId)
            : undefined;

    return (
        <section
            aria-label={current ? 'Current activity' : 'Recent turns'}
            className="haus-hover-card__section border-separator flex min-w-0 flex-col gap-1 border-t text-xs empty:hidden"
        >
            {current ? (
                <AgentHoverLive agentId={agentId} current={current} serverId={serverId} />
            ) : (
                <AgentHoverRecentTurns agentId={agentId} serverId={serverId} />
            )}
        </section>
    );
}

function AgentHoverLive({
    agentId,
    current,
    serverId,
}: {
    agentId: string;
    current: AgentCurrentActivity;
    serverId: string;
}) {
    const now = useRelativeNow(1000);
    const preview = useAgentActivityPreview(serverId, agentId);
    const live = formatHoverLiveLine(current, now);
    const delegations = formatAgentDelegationSummary(current.activeDelegations, now);
    const log = selectHoverLogLines(preview.data?.events ?? [], current);
    const title = useRunTitle(serverId, agentId, current.runId);

    return (
        <>
            {title.kind === 'none' ? null : (
                <p className="flex min-h-4 min-w-0 gap-1.5">
                    <span className="text-foreground min-w-0 truncate">
                        {title.kind === 'text' ? title.text : null}
                    </span>
                    {title.place ? (
                        <span className="text-muted shrink-0">{title.place}</span>
                    ) : null}
                </p>
            )}
            <HoverTimedRow className="text-accent font-medium" line={live} />
            {delegations ? <HoverTimedRow className="text-foreground" line={delegations} /> : null}
            {log.length > 0 ? (
                <ul className="mt-1 flex min-w-0 flex-col gap-1">
                    {log.map((line) => (
                        <HoverLogRow key={line.id} line={line} />
                    ))}
                </ul>
            ) : null}
        </>
    );
}

function AgentHoverRecentTurns({ agentId, serverId }: { agentId: string; serverId: string }) {
    const turns = useAgentTurns(serverId, agentId, agentHoverTurnRead);
    const rows = collapseRecentActivity(
        groupAgentActivityTurns([], turns.data ?? []),
        recentTurnRows
    );
    const titleOf = useTurnRowTitles(
        serverId,
        agentId,
        rows.map((row) => row.latest)
    );
    if (!turns.data) {
        return null;
    }
    if (rows.length === 0) {
        return <p className="text-muted">No turns yet.</p>;
    }
    return (
        <ul className="flex min-w-0 flex-col gap-1">
            {rows.map((row) => (
                <AgentHoverTurn key={row.latest.runId} row={row} title={titleOf(row.latest)} />
            ))}
        </ul>
    );
}
