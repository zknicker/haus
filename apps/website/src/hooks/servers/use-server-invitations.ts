import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useServerInvitations(serverId: string | undefined, enabled: boolean) {
    return hausTrpc.invitation.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: enabled && serverId !== undefined }
    );
}

export function useServerInvitationCreate() {
    const utils = hausTrpc.useUtils();

    return hausTrpc.invitation.create.useMutation({
        onSuccess: () => utils.invitation.list.invalidate(),
    });
}

export function useServerInvitationRevoke(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        revoke: (invitationId: string) =>
            void write({
                field: 'status',
                record: `invitation:${invitationId}`,
                send: () => client.invitation.revoke.mutate({ invitationId, serverId }),
                shows: [
                    shown(hausTrpc.invitation.list, { serverId }, (invitations) =>
                        removeItem(invitations, ({ id }) => id === invitationId)
                    ),
                ],
            }),
    };
}
