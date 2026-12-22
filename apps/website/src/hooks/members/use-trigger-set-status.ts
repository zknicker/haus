import type { TriggerStatus } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { triggerShown } from './trigger-shown.ts';

export function useTriggerSetStatus(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return {
        setStatus: (triggerId: string, status: TriggerStatus) =>
            void write({
                field: 'status',
                record: `trigger:${triggerId}`,
                send: () => client.trigger.setStatus.mutate({ serverId, status, triggerId }),
                shows: triggerShown(serverId, triggerId, (trigger) => ({ ...trigger, status })),
            }),
    };
}
