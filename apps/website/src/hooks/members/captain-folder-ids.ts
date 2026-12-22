const pendingPrefix = 'pending-';
const savedByPending = new Map<string, string>();
const pendingBySaved = new Map<string, string>();

export function pendingFolderId() {
    return `${pendingPrefix}${crypto.randomUUID()}`;
}

export function noteFolderSaved(pendingId: string, folderId: string) {
    savedByPending.set(pendingId, folderId);
    pendingBySaved.set(folderId, pendingId);
}

export function currentFolderId(folderId: string) {
    return savedByPending.get(folderId) ?? folderId;
}

export function savedFolderId(folderId: string) {
    const current = currentFolderId(folderId);
    return current.startsWith(pendingPrefix) ? null : current;
}

export function captainFolderKey(folderId: string) {
    return pendingBySaved.get(folderId) ?? folderId;
}
