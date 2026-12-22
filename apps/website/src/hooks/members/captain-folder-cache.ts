import type { CaptainFolders } from '@haus/api';

export function applyCreate(folders: CaptainFolders, id: string, name: string, agentId?: string) {
    const filed = agentId ? applyMove(folders, agentId, null) : folders;
    return {
        folders: [...filed.folders, { agentIds: agentId ? [agentId] : [], id, name: name.trim() }],
    } satisfies CaptainFolders;
}

export function applyRename(folders: CaptainFolders, folderId: string, name: string) {
    return {
        folders: folders.folders.map((folder) =>
            folder.id === folderId ? { ...folder, name: name.trim() } : folder
        ),
    } satisfies CaptainFolders;
}

export function applyDelete(folders: CaptainFolders, folderId: string) {
    return {
        folders: folders.folders.filter((folder) => folder.id !== folderId),
    } satisfies CaptainFolders;
}

export function applyMove(folders: CaptainFolders, agentId: string, folderId: string | null) {
    if (folderId && !folders.folders.some((folder) => folder.id === folderId)) {
        return folders;
    }
    return {
        folders: folders.folders.map((folder) => {
            const rest = folder.agentIds.filter((id) => id !== agentId);
            return {
                ...folder,
                agentIds: folder.id === folderId ? [...rest, agentId].sort() : rest,
            };
        }),
    } satisfies CaptainFolders;
}
