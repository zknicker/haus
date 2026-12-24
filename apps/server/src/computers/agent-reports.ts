export interface AgentReportsChange {
    agentIds: readonly string[];
    serverId: string;
}

export class AgentReports<Item extends { agentId: string }> {
    private readonly listeners = new Set<(change: AgentReportsChange) => void>();
    private readonly reports = new Map<
        string,
        { items: ReadonlyMap<string, readonly Item[]>; serverId: string }
    >();

    report(serverId: string, computerId: string, items: readonly Item[]) {
        const now = new Map<string, Item[]>();
        for (const item of items) {
            now.set(item.agentId, [...(now.get(item.agentId) ?? []), item]);
        }
        const before = this.reports.get(computerId)?.items ?? new Map<string, readonly Item[]>();
        this.reports.set(computerId, { items: now, serverId });
        const agentIds = [...new Set([...before.keys(), ...now.keys()])].filter(
            (agentId) => JSON.stringify(before.get(agentId)) !== JSON.stringify(now.get(agentId))
        );
        if (agentIds.length > 0) {
            for (const listener of this.listeners) {
                listener({ agentIds, serverId });
            }
        }
    }

    forget(computerId: string) {
        const report = this.reports.get(computerId);
        if (report) {
            this.report(report.serverId, computerId, []);
            this.reports.delete(computerId);
        }
    }

    forgetServer(serverId: string) {
        for (const [computerId, report] of this.reports) {
            if (report.serverId === serverId) {
                this.forget(computerId);
            }
        }
    }

    of(computerId: string, agentId: string) {
        return this.reports.get(computerId)?.items.get(agentId) ?? [];
    }

    onChange(listener: (change: AgentReportsChange) => void) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
}
