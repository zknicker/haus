import { ItemCard } from '@heroui-pro/react';
import { Chip, Meter } from '@heroui/react';
import { ArrowUp02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { Sparkline } from '../../components/ui/sparkline.tsx';
import { cn } from '../../lib/utils.ts';
import { AgentAvatar } from '../members/agent-avatar.tsx';
import { formatTokens } from '../stats/usage-format.ts';
import {
    type ActiveAgent,
    type AgentSpike,
    agentSpikeLabel,
    agentWeekLabel,
} from './active-agents.ts';
import { StripListMark, StripListRow, stripMarkSize } from './strip-list-row.tsx';

const sparklineHeight = 14;
const sparklineWidth = 48;

export function CaptainActivityRow({
    activity,
    onOpen,
    share,
}: {
    activity: ActiveAgent;
    onOpen: () => void;
    share: number;
}) {
    const isLive = activity.activityLabel !== null;
    const name = activity.agent.displayName;

    return (
        <StripListRow
            label={agentWeekLabel(activity)}
            onOpen={onOpen}
            tone={activity.spike === null ? 'default' : 'warning'}
        >
            <StripListMark>
                <AgentAvatar agent={activity.agent} size={stripMarkSize} />
            </StripListMark>
            <ItemCard.Content className="gap-1.5">
                <span className="flex min-w-0 items-center gap-2">
                    <ItemCard.Title className="min-w-0 flex-1">{name}</ItemCard.Title>
                    {activity.spike === null ? null : <AgentSpikeChip spike={activity.spike} />}
                    <span className="text-foreground shrink-0 text-sm font-medium tabular-nums">
                        {formatTokens(activity.totalTokens)}
                    </span>
                </span>
                <span className="flex min-w-0 items-center gap-3">
                    <Meter
                        aria-label={`${name}'s week against the busiest Captain's`}
                        className="min-w-0 flex-1"
                        color={isLive ? 'accent' : 'default'}
                        size="sm"
                        value={share}
                    >
                        <Meter.Track>
                            <Meter.Fill />
                        </Meter.Track>
                    </Meter>
                    <Sparkline
                        className={cn('shrink-0', isLive ? 'text-accent' : 'text-muted')}
                        height={sparklineHeight}
                        isLive={isLive}
                        values={activity.days}
                        width={sparklineWidth}
                    />
                </span>
                {isLive ? (
                    <span className="text-accent truncate text-xs">{activity.activityLabel}</span>
                ) : null}
            </ItemCard.Content>
        </StripListRow>
    );
}

export function AgentSpikeChip({ spike }: { spike: AgentSpike }) {
    return (
        <Chip className="shrink-0" color="warning" size="sm" variant="primary">
            <Icon icon={ArrowUp02Icon} size={12} strokeWidth={2} />
            <Chip.Label>{agentSpikeLabel(spike)}</Chip.Label>
        </Chip>
    );
}
