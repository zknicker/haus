const chunkSize = 20;

export async function settleEvalCleanup(operation, timeoutMs = 60_000) {
    let timer;
    try {
        return await Promise.race([
            operation.then(() => true),
            new Promise((resolve) => {
                timer = setTimeout(() => resolve(false), timeoutMs);
                timer.unref?.();
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

export function chunkIds(ids, size = chunkSize) {
    const chunks = [];
    for (let index = 0; index < ids.length; index += size) {
        chunks.push(ids.slice(index, index + size));
    }
    return chunks;
}

export async function cleanupEvalChats({ serverId, trpc }, { chatIds, projectIds }) {
    const owned = { chatIds: [...new Set(chatIds)], projectIds: [...new Set(projectIds)] };
    for (const chunk of chunkIds(owned.chatIds)) {
        await trpc('dev.cleanupEvalChats', { chatIds: chunk, projectIds: [], serverId });
    }
    for (const chunk of chunkIds(owned.projectIds)) {
        await trpc('dev.cleanupEvalChats', { chatIds: [], projectIds: chunk, serverId });
    }
    return owned;
}
