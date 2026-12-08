import type { CaptainFolder } from '@haus/api';
import { splitCaptainsByPin } from './captain-pins.ts';

export interface CaptainFolderGroup {
    agentIds: readonly string[];
    id: string;
    name: string;
}

export interface CaptainGroups {
    folders: readonly CaptainFolderGroup[];
    loose: readonly string[];
    pinned: readonly string[];
}

export function groupCaptains(
    agentIds: readonly string[],
    unpinnedAgentIds: readonly string[] | null,
    folders: readonly CaptainFolder[] | null
) {
    const { pinned, unpinned } = splitCaptainsByPin(agentIds, unpinnedAgentIds);
    const folderByAgent = new Map<string, string>();
    for (const folder of folders ?? []) {
        for (const agentId of folder.agentIds) {
            folderByAgent.set(agentId, folder.id);
        }
    }
    return {
        folders: (folders ?? []).map((folder) => ({
            agentIds: unpinned.filter((agentId) => folderByAgent.get(agentId) === folder.id),
            id: folder.id,
            name: folder.name,
        })),
        loose: unpinned.filter((agentId) => !folderByAgent.has(agentId)),
        pinned,
    } satisfies CaptainGroups;
}
