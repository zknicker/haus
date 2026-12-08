const runtimeLabels: Record<string, string> = {
    'claude-code': 'Claude Code',
    codex: 'Codex',
    'grok-build': 'Grok',
};

export const agentSeriesColors = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
] as const;

export const otherSeriesColor = 'var(--chart-5)';

export function runtimeUsageLabel(runtimeId: string) {
    return runtimeLabels[runtimeId] ?? runtimeId;
}

export function agentSeriesColorMap(
    rosterAgentIds: readonly string[],
    namedAgentIds: readonly string[]
): Map<string, string> {
    const slots = agentSeriesColors.length;
    const named = new Set(namedAgentIds);
    const colors = new Map<string, string>();
    const homeless: string[] = [];
    for (const [index, agentId] of rosterAgentIds.entries()) {
        if (!named.has(agentId)) {
            continue;
        }
        if (index < slots) {
            colors.set(agentId, agentSeriesColors[index] as string);
        } else {
            homeless.push(agentId);
        }
    }
    const free = agentSeriesColors.filter((_, index) => {
        const owner = rosterAgentIds[index];
        return !(owner && named.has(owner));
    });
    for (const [index, agentId] of homeless.entries()) {
        const color = free[index];
        if (color) {
            colors.set(agentId, color);
        }
    }
    return colors;
}
