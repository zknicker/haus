import type { ServerRole } from '@haus/api/membership';
import { useNavigate } from 'react-router-dom';
import { serversRoute } from '../../features/servers/server-routes.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { memberRemovedShown, memberShown } from '../members/member-shown.ts';

export function useMembershipActions(serverId: string) {
    const utils = hausTrpc.useUtils();
    const { client } = utils;
    const navigate = useNavigate();
    const { error, write } = useInstantWrite('inline');

    return {
        changeRole: async (userId: string, role: ServerRole, confirmation?: string) => {
            await write({
                field: 'role',
                record: `member:${userId}`,
                send: () =>
                    client.member.changeRole.mutate({ confirmation, role, serverId, userId }),
                shows: memberShown(serverId, userId, (member) => ({ ...member, role })),
            });
            void utils.server.list.invalidate();
        },
        error,
        leave: hausTrpc.member.leave.useMutation({
            onSuccess: async () => {
                await Promise.all([
                    utils.member.list.invalidate(),
                    utils.server.bySlug.invalidate(),
                    utils.server.list.invalidate(),
                    utils.chat.list.invalidate(),
                ]);
                navigate(serversRoute);
            },
        }),
        remove: (userId: string, confirmation: string) =>
            write({
                field: 'membership',
                record: `member:${userId}`,
                send: () => client.member.remove.mutate({ confirmation, serverId, userId }),
                shows: memberRemovedShown(serverId, userId),
            }),
    };
}
