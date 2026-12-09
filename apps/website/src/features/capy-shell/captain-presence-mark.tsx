import { Badge } from '@heroui/react';
import { WorkingDots } from '../../components/ui/working-dots.tsx';
import type { CaptainPresence } from './sidebar-model.ts';

export function CaptainPresenceBadge({ presence }: { presence: CaptainPresence | null }) {
    const working = presence === 'working';
    return (
        <>
            <Badge
                color="default"
                data-agent-status={working ? 'working' : undefined}
                data-working-badge={working}
                placement="bottom-right"
                size="sm"
            >
                <WorkingDots active={working} />
            </Badge>
            {presence && !working ? (
                <Badge
                    color={presenceBadgeColors[presence]}
                    data-agent-status={presence}
                    placement="bottom-right"
                    size="sm"
                />
            ) : null}
        </>
    );
}

export const presenceLabels = {
    error: 'needs attention',
    paused: 'paused',
    working: 'working',
} as const satisfies Record<CaptainPresence, string>;

const presenceBadgeColors = {
    error: 'danger',
    paused: 'default',
} as const satisfies Record<Exclude<CaptainPresence, 'working'>, string>;
