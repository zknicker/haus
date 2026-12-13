import * as React from 'react';
import { humanDirectory } from '../../features/servers/human-identity.ts';
import { useMembers } from './use-members.ts';

export function useHumanDirectory(serverId: string | undefined, options?: { enabled?: boolean }) {
    const directory = useMembers(serverId, options);
    const members = directory.data?.members;
    const viewerUserId = directory.data?.viewerUserId;

    return React.useMemo(
        () => humanDirectory(members ?? [], viewerUserId),
        [members, viewerUserId]
    );
}
