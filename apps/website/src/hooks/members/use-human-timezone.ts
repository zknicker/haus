import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { withSavingToast } from '../../lib/saving-toast.ts';
import { memberShown } from './member-shown.ts';

export function useHumanTimezone(serverId: string, userId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        save: (timezone: string) =>
            withSavingToast(() =>
                savedOrThrow(
                    write({
                        field: 'timezone',
                        record: `member:${userId}`,
                        send: () => client.member.setTimezone.mutate({ serverId, timezone }),
                        shows: memberShown(serverId, userId, (member) => ({ ...member, timezone })),
                    })
                )
            ),
    };
}
