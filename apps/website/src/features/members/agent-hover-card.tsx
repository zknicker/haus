import type * as React from 'react';
import { CursorHoverCard } from '../../components/ui/cursor-hover-card.tsx';
import { AgentHoverCardContent } from './agent-hover-card-content.tsx';

/**
 * The one Captain hover card, used on mentions, chat avatars, and the sidebar's
 * Captain tiles. It follows the pointer, follows the app theme, and grows with
 * its rows up to a cap; past it, the activity rows truncate.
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
            theme="app"
            triggerClassName={triggerClassName}
        >
            {children}
        </CursorHoverCard>
    );
}

const agentHoverCardClassName =
    'haus-hover-card--sectioned w-max max-w-[min(42rem,calc(100vw-1.5rem))]';
