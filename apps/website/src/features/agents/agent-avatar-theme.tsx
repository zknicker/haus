import type { Agent } from '@haus/api';
import type { ReactNode } from 'react';
import { AvatarBackgrounds } from '../../components/ui/entity-avatar.tsx';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { resolveAgentColor } from './agent-color.ts';

export function AgentAvatarTheme({
    children,
    serverId,
}: {
    children: ReactNode;
    serverId: string;
}) {
    const { data } = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectAvatarBackgrounds }
    );
    return <AvatarBackgrounds value={data ?? emptyPalette}>{children}</AvatarBackgrounds>;
}

const emptyPalette = {};

function selectAvatarBackgrounds(agents: Agent[]) {
    return Object.fromEntries(
        agents.flatMap((agent) =>
            agent.avatarUrl ? [[agent.avatarUrl, resolveAgentColor(agent)] as const] : []
        )
    );
}
