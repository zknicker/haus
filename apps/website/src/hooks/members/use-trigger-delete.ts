import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { triggerRemovedShown } from './trigger-shown.ts';

export function useTriggerDelete(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const { error, reset, write } = useInstantWrite('inline');

    return {
        deleteTrigger: async (triggerId: string) => {
            const outcome = await write({
                field: 'removed',
                record: `trigger:${triggerId}`,
                send: () => utils.client.trigger.delete.mutate({ serverId, triggerId }),
                shows: triggerRemovedShown(serverId, triggerId),
            });
            if (outcome.saved) {
                void utils.trigger.history.invalidate({ agentId, serverId });
            }
            return outcome;
        },
        error,
        reset,
    };
}
