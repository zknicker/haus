import type { DevServer } from '@haus/api';

export interface DevServersChange {
    agentIds: readonly string[];
    serverId: string;
}

export class DevServers {
    private readonly listeners = new Set<(change: DevServersChange) => void>();
    private readonly reports = new Map<
        string,
        { ports: ReadonlyMap<string, readonly number[]>; serverId: string }
    >();

    report(serverId: string, computerId: string, servers: readonly DevServer[]) {
        const ports = new Map<string, number[]>();
        for (const { agentId, port } of servers) {
            ports.set(agentId, [...(ports.get(agentId) ?? []), port]);
        }
        this.replace(serverId, computerId, ports);
    }

    disconnect(computerId: string) {
        const report = this.reports.get(computerId);
        if (report) {
            this.replace(report.serverId, computerId, new Map());
            this.reports.delete(computerId);
        }
    }

    ports(computerId: string, agentId: string) {
        return this.reports.get(computerId)?.ports.get(agentId) ?? [];
    }

    onChange(listener: (change: DevServersChange) => void) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }

    private replace(
        serverId: string,
        computerId: string,
        ports: ReadonlyMap<string, readonly number[]>
    ) {
        const before = this.reports.get(computerId)?.ports ?? new Map<string, readonly number[]>();
        this.reports.set(computerId, { ports, serverId });
        const agentIds = [...new Set([...before.keys(), ...ports.keys()])].filter(
            (agentId) => String(before.get(agentId)) !== String(ports.get(agentId))
        );
        if (agentIds.length > 0) {
            for (const listener of this.listeners) {
                listener({ agentIds, serverId });
            }
        }
    }
}
