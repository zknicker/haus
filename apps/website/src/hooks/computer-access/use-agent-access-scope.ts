import type { ComputerAgentAccessScope } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { computerShown } from '../servers/computer-shown.ts';

export function useAgentAccessScope(serverId: string, computerId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return {
        setScope: (scope: ComputerAgentAccessScope) =>
            void write({
                field: 'agentAccessScope',
                record: `computer:${computerId}`,
                send: () =>
                    client.computer.setAgentAccessScope.mutate({ computerId, scope, serverId }),
                shows: [
                    computerShown(serverId, computerId, (computer) => ({
                        ...computer,
                        agentAccessScope: scope,
                    })),
                ],
            }),
    };
}
