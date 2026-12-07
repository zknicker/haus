import type { AgentPins } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useUnpinnedAgentIds(serverId: string) {
    return (
        hausTrpc.agent.pins.useQuery(
            { serverId },
            { ...queryPolicy.syncedSnapshot, enabled: serverId !== '', select: selectUnpinned }
        ).data ?? null
    );
}

export function useSetAgentPinned(serverId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.agent.setPinned.useMutation({
        onMutate: async ({ agentId, pinned }) => {
            const input = { serverId };
            await utils.agent.pins.cancel(input);
            const previous = utils.agent.pins.getData(input);
            utils.agent.pins.setData(input, (current) =>
                applyPin(current ?? allPinned, agentId, pinned)
            );
            return previous;
        },
        onError: (_error, _input, previous) => {
            utils.agent.pins.setData({ serverId }, previous ?? allPinned);
        },
        onSettled: () => utils.agent.pins.invalidate({ serverId }),
    });
    const { mutate } = mutation;
    return React.useCallback(
        (agentId: string, pinned: boolean) => mutate({ agentId, pinned, serverId }),
        [mutate, serverId]
    );
}

export function applyPin(pins: AgentPins, agentId: string, pinned: boolean) {
    const rest = pins.unpinnedAgentIds.filter((id) => id !== agentId);
    return { unpinnedAgentIds: pinned ? rest : [...rest, agentId].sort() } satisfies AgentPins;
}

const allPinned: AgentPins = { unpinnedAgentIds: [] };

function selectUnpinned(pins: AgentPins) {
    return pins.unpinnedAgentIds;
}
