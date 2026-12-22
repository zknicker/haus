import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { computerShown } from '../servers/computer-shown.ts';

export function useComputerUseEnabled(serverId: string, computerId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return {
        setEnabled: (enabled: boolean) =>
            write({
                field: 'computerUseEnabled',
                record: `computer:${computerId}`,
                send: () =>
                    client.computer.setComputerUse.mutate({ computerId, enabled, serverId }),
                shows: [
                    computerShown(serverId, computerId, (computer) => ({
                        ...computer,
                        computerUseEnabled: enabled,
                    })),
                ],
            }),
    };
}
