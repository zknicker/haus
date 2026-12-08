import type * as React from 'react';
import { CursorHoverCard } from '../../components/ui/cursor-hover-card.tsx';
import { usePreloadAgentHoverCard } from '../../hooks/members/use-preload-agent-hover-card.ts';
import { AgentHoverCardContent } from './agent-hover-card-content.tsx';

/**
 * The Captain hover card on mentions and chat avatars. It follows the pointer
 * and the app theme; the sidebar's Captain tiles anchor the same content
 * beside the sidebar (`CaptainTileHoverCard`).
 */
export function AgentHoverCard({
    agentId,
    agentName,
    children,
    serverId,
    triggerClassName,
}: {
    agentId: string;
    agentName: string;
    children: React.ReactNode;
    serverId: string;
    triggerClassName?: string;
}) {
    const preload = usePreloadAgentHoverCard(serverId, agentId);
    return (
        <CursorHoverCard
            className={agentHoverCardClassName}
            content={
                <AgentHoverCardContent
                    agentId={agentId}
                    agentName={agentName}
                    serverId={serverId}
                />
            }
            onHoverIntent={preload}
            theme="app"
            triggerClassName={triggerClassName}
        >
            {children}
        </CursorHoverCard>
    );
}

export const agentHoverCardClassName = 'haus-hover-card--sectioned w-80 max-w-[calc(100vw-1.5rem)]';
