import type { CaptainFolder } from '@haus/api';

export interface CaptainFolderGroup {
    agentIds: readonly string[];
    id: string;
    name: string;
}

export interface CaptainGroups {
    folders: readonly CaptainFolderGroup[];
    loose: readonly string[];
}

export function groupCaptains(
    agentIds: readonly string[],
    folders: readonly CaptainFolder[] | null
) {
    const folderByAgent = new Map<string, string>();
    for (const folder of folders ?? []) {
        for (const agentId of folder.agentIds) {
            folderByAgent.set(agentId, folder.id);
        }
    }
    return {
        folders: (folders ?? []).map((folder) => ({
            agentIds: agentIds.filter((agentId) => folderByAgent.get(agentId) === folder.id),
            id: folder.id,
            name: folder.name,
        })),
        loose: agentIds.filter((agentId) => !folderByAgent.has(agentId)),
    } satisfies CaptainGroups;
}

export function captainsInSidebarOrder(
    agentIds: readonly string[],
    folders: readonly CaptainFolder[] | null
) {
    const groups = groupCaptains(agentIds, folders);
    return [...groups.loose, ...groups.folders.flatMap((folder) => folder.agentIds)];
}
