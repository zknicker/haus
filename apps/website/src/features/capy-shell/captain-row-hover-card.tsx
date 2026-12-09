import type * as React from 'react';
import { AgentHoverCardContent } from '../members/agent-hover-card-content.tsx';
import { agentHoverCardClassName } from '../members/agent-hover-card.tsx';
import { SidebarHoverCard } from '../shell/sidebar-hover-card.tsx';

export function CaptainRowHoverCard({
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
            triggerClassName="flex min-w-0 flex-1 items-center gap-3"
        >
            {children}
        </SidebarHoverCard>
    );
}
