import type { Agent } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

export function agentShown(serverId: string, agentId: string, change: (agent: Agent) => Agent) {
    return [
        shown(hausTrpc.agent.list, { serverId }, (agents) =>
            changeItem(agents, (agent) => agent.id === agentId, change)
        ),
        shown(hausTrpc.agent.get, { agentId, serverId }, change),
    ];
}
