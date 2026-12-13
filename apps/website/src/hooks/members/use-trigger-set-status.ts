import type { TriggerStatus } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { withSaveErrorToast } from '../../lib/saving-toast.ts';

export function useTriggerSetStatus(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.trigger.setStatus.useMutation({
        onSuccess: () => utils.trigger.list.invalidate({ agentId, serverId }),
    });

    return {
        ...mutation,
        setStatus: (triggerId: string, status: TriggerStatus) =>
            withSaveErrorToast(() => mutation.mutateAsync({ serverId, status, triggerId })).catch(
                () => undefined
            ),
    };
}
