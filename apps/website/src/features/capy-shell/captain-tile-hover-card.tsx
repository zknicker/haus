import { HoverCard } from '@heroui-pro/react';
import * as React from 'react';
import {
    entityHoverDelay,
    hausThemedHoverCardClassName,
} from '../../components/ui/cursor-hover-card.tsx';
import { useCloseWhenAppLeaves } from '../../hooks/shell/use-close-when-app-leaves.ts';
import { cn } from '../../lib/utils.ts';
import { AgentHoverCardContent } from '../members/agent-hover-card-content.tsx';
import { agentHoverCardClassName } from '../members/agent-hover-card.tsx';

const sidebarGap = 8;

export function CaptainTileHoverCard({
    agentId,
    agentName,
    children,
    serverId,
}: {
    agentId: string;
    agentName: string;
    children: React.ReactNode;
    serverId: string;
}) {
    const [open, setOpen] = React.useState(false);
    const [offset, setOffset] = React.useState(sidebarGap);
    const triggerRef = React.useRef<HTMLSpanElement>(null);
    const handleOpenChange = (next: boolean) => {
        if (next) {
            setOffset(sidebarEdgeOffset(triggerRef.current));
        }
        setOpen(next);
    };
    useCloseWhenAppLeaves(open, () => setOpen(false));

    return (
        <HoverCard
            closeDelay={entityHoverDelay.close}
            onOpenChange={handleOpenChange}
            open={open}
            openDelay={entityHoverDelay.open}
        >
            <HoverCard.Trigger className="block" ref={triggerRef}>
                {children}
            </HoverCard.Trigger>
            <HoverCard.Content
                aria-label={agentName}
                className={cn(hausThemedHoverCardClassName, agentHoverCardClassName)}
                offset={offset}
                placement="right top"
            >
                <AgentHoverCardContent
                    agentId={agentId}
                    agentName={agentName}
                    serverId={serverId}
                />
            </HoverCard.Content>
        </HoverCard>
    );
}

export function sidebarEdgeOffset(trigger: Element | null) {
    const sidebar = trigger?.closest('[data-slot="sidebar"]');
    if (!(trigger && sidebar)) {
        return sidebarGap;
    }
    const overhang = sidebar.getBoundingClientRect().right - trigger.getBoundingClientRect().right;
    return Math.max(0, overhang) + sidebarGap;
}
