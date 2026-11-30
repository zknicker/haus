import { HoverCard } from '@heroui-pro/react';
import * as React from 'react';
import {
    CursorHoverCard,
    hausThemedHoverCardClassName,
} from '../../components/ui/cursor-hover-card.tsx';
import { useCloseWhenAppLeaves } from '../../hooks/shell/use-close-when-app-leaves.ts';
import { AgentHoverCardContent } from './agent-hover-card-content.tsx';

/**
 * Where the card opens: `cursor` follows the pointer over a mention or avatar;
 * `sidebar` opens beside the sidebar's Captain tiles after a short delay.
 */
export type AgentHoverCardAnchor = 'cursor' | 'sidebar';

/**
 * The one Captain hover card. It follows the app theme and grows with its rows
 * up to a cap; past it, the activity rows truncate.
 */
export function AgentHoverCard({
    agentId,
    agentName,
    anchor = 'cursor',
    children,
    serverId,
}: {
    agentId: string;
    agentName: string;
    anchor?: AgentHoverCardAnchor;
    children: React.ReactNode;
    serverId: string;
}) {
    const content = (
        <AgentHoverCardContent agentId={agentId} agentName={agentName} serverId={serverId} />
    );
    if (anchor === 'sidebar') {
        return (
            <SidebarAgentHoverCard agentName={agentName} content={content}>
                {children}
            </SidebarAgentHoverCard>
        );
    }
    return (
        <CursorHoverCard className={agentHoverCardClassName} content={content} theme="app">
            {children}
        </CursorHoverCard>
    );
}

function SidebarAgentHoverCard({
    agentName,
    children,
    content,
}: {
    agentName: string;
    children: React.ReactNode;
    content: React.ReactNode;
}) {
    const [open, setOpen] = React.useState(false);
    const [offset, setOffset] = React.useState(sidebarCardGap);
    useCloseWhenAppLeaves(open, () => setOpen(false));

    return (
        <HoverCard closeDelay={150} onOpenChange={setOpen} open={open} openDelay={400}>
            <HoverCard.Trigger
                className="block"
                onPointerEnter={(event) => setOffset(offsetPastSidebar(event.currentTarget))}
            >
                {children}
            </HoverCard.Trigger>
            <HoverCard.Content
                aria-label={agentName}
                className={`${hausThemedHoverCardClassName} ${agentHoverCardClassName}`}
                offset={offset}
                placement="right top"
            >
                {content}
            </HoverCard.Content>
        </HoverCard>
    );
}

const agentHoverCardClassName =
    'haus-hover-card--sectioned w-max max-w-[min(42rem,calc(100vw-1.5rem))]';

const sidebarCardGap = 8;

function offsetPastSidebar(tile: HTMLElement) {
    const grid = tile.closest('ul');
    if (!grid) {
        return sidebarCardGap;
    }
    return (
        grid.getBoundingClientRect().right - tile.getBoundingClientRect().right + sidebarCardGap * 3
    );
}
