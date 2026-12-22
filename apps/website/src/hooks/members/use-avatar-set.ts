import type { AvatarBytesInput, AvatarTarget } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { type Shown, savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { agentShown } from './agent-shown.ts';
import { memberShown } from './member-shown.ts';

export function useAgentAvatar(serverId: string, agentId: string) {
    return useAvatarSet(serverId, { agentId, kind: 'agent' }, `agent:${agentId}`, (avatarUrl) =>
        agentShown(serverId, agentId, (agent) => ({ ...agent, avatarUrl }))
    );
}

export function useHumanAvatar(serverId: string, userId: string) {
    return useAvatarSet(serverId, { kind: 'user' }, `member:${userId}`, (avatarUrl) =>
        memberShown(serverId, userId, (member) => ({ ...member, avatarUrl }))
    );
}

function useAvatarSet(
    serverId: string,
    target: AvatarTarget,
    record: string,
    shows: (avatarUrl: string | null) => readonly Shown[]
) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite('inline');

    return {
        setAvatar: ({ bytesBase64, mediaType }: AvatarBytesInput) =>
            savedOrThrow(
                write({
                    field: 'avatar',
                    record,
                    saved: ({ avatarUrl }) => shows(avatarUrl),
                    send: async () => {
                        const avatar = await client.avatar.set.mutate({
                            bytesBase64,
                            mediaType,
                            serverId,
                            target,
                        });
                        await loadPicture(avatar.avatarUrl);
                        return avatar;
                    },
                    shows: shows(`data:${mediaType};base64,${bytesBase64}`),
                })
            ),
    };
}

async function loadPicture(url: string | null) {
    if (url) {
        const image = new Image();
        image.src = url;
        await image.decode().catch(() => undefined);
    }
}
