import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useServerInvitations(serverId: string | undefined, enabled: boolean) {
    return hausTrpc.invitation.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: enabled && serverId !== undefined }
    );
}

export function useServerInvitationCommands() {
    const utils = hausTrpc.useUtils();
    const refresh = () => utils.invitation.list.invalidate();

    return {
        create: hausTrpc.invitation.create.useMutation({ onSuccess: refresh }),
        revoke: hausTrpc.invitation.revoke.useMutation({ onSuccess: refresh }),
    };
}
