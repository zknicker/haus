export interface CaptainPinSplit {
    pinned: readonly string[];
    unpinned: readonly string[];
}

export function splitCaptainsByPin(
    agentIds: readonly string[],
    unpinnedAgentIds: readonly string[] | null
) {
    if (!unpinnedAgentIds || unpinnedAgentIds.length === 0) {
        return { pinned: agentIds, unpinned: [] } satisfies CaptainPinSplit;
    }
    const unpinned = new Set(unpinnedAgentIds);
    return {
        pinned: agentIds.filter((id) => !unpinned.has(id)),
        unpinned: agentIds.filter((id) => unpinned.has(id)),
    } satisfies CaptainPinSplit;
}
