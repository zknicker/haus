import type * as React from 'react';
import { AgentHoverCardContent } from '../members/agent-hover-card-content.tsx';
import { agentHoverCardClassName } from '../members/agent-hover-card.tsx';
import { SidebarHoverCard } from '../shell/sidebar-hover-card.tsx';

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
    return (
        <SidebarHoverCard
            className={agentHoverCardClassName}
            content={
                <AgentHoverCardContent
                    agentId={agentId}
                    agentName={agentName}
                    serverId={serverId}
                />
            }
            label={agentName}
            triggerClassName="block"
        >
            {children}
        </SidebarHoverCard>
    );
}
