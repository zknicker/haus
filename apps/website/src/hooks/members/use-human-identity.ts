import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { withSavingToast } from '../../lib/saving-toast.ts';
import { memberShown } from './member-shown.ts';

export function useHumanIdentity(serverId: string, userId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        save: (identity: { description: string; displayName: string; handle?: string }) => {
            const description = identity.description.trim() || null;
            const displayName = identity.displayName.trim();
            const handle = identity.handle?.trim() || undefined;
            return withSavingToast(() =>
                savedOrThrow(
                    write({
                        field: handle ? 'handle' : 'name',
                        record: `member:${userId}`,
                        send: () =>
                            client.member.updateProfile.mutate({
                                description,
                                displayName,
                                handle,
                                serverId,
                            }),
                        shows: memberShown(serverId, userId, (member) => ({
                            ...member,
                            description,
                            displayName,
                            handle: handle ?? member.handle,
                        })),
                    })
                )
            );
        },
    };
}
