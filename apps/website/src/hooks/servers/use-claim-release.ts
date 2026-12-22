import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useClaimRelease(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showReleaseError);

    return {
        release: ({ messageId, version }: { messageId: string; version: number }) =>
            void write({
                field: 'assignee',
                record: `claim:${messageId}`,
                send: (expectedVersion) =>
                    client.claim.assign.mutate({
                        assignee: null,
                        expectedVersion,
                        messageId,
                        serverId,
                    }),
                shows: [
                    shown(hausTrpc.claim.list, { serverId }, (list) => ({
                        ...list,
                        claims: list.claims.map((item) =>
                            item.message.id === messageId
                                ? { ...item, claim: { ...item.claim, assigneeAgentId: null } }
                                : item
                        ),
                    })),
                ],
                version: { expected: version, of: ({ claim }) => claim.version },
            }),
    };
}

function showReleaseError(error: Error) {
    toast.danger(`Could not release the claim: ${error.message}`);
}
