import type { ServerMember } from '@haus/api/membership';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, removeItem, shown } from '../../lib/instant-write.ts';

export function memberShown(
    serverId: string,
    userId: string,
    change: (member: ServerMember) => ServerMember
) {
    return [
        shown(hausTrpc.member.list, { serverId }, (directory) => ({
            ...directory,
            members: changeItem(directory.members, (member) => member.userId === userId, change),
        })),
        shown(hausTrpc.member.get, { serverId, userId }, change),
    ];
}

export function memberRemovedShown(serverId: string, userId: string) {
    return [
        shown(hausTrpc.member.list, { serverId }, (directory) => ({
            ...directory,
            members: removeItem(directory.members, (member) => member.userId === userId),
        })),
    ];
}
