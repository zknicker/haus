import type { InvocationRequestFrame, InvocationResultFrame } from '@haus/api';
import { eq } from 'drizzle-orm';
import { readAccessibleComputerIds } from '../computer-access/agent-access.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import { browserRoute, shareForRun } from './browser-target.ts';

type Connections = Pick<ComputerConnections, 'appBrowsers' | 'isOnline' | 'requestBrowser'>;

async function chromeStatus(connections: Connections, id: string) {
    if (!connections.isOnline(id)) {
        return 'offline';
    }
    try {
        const { value } = await connections.requestBrowser(id, { kind: 'get' });
        if (!value.enabled || !value.configured) {
            return 'disconnected';
        }
        return value.status?.cdpState ?? 'unknown';
    } catch {
        return 'unknown';
    }
}

export async function browserInventory(
    db: HausDatabase,
    connections: Connections,
    agent: { serverId: string; computerId: string | null },
    frame: InvocationRequestFrame
) {
    const { agentId, runId, seq, toolCallId } = frame;
    const { serverId } = agent;
    const subject = { agentId, serverId };
    const [host, rule, allowed, devices] = await Promise.all([
        shareForRun(db, { frame, serverId, browsers: connections.appBrowsers }),
        browserRoute(db, serverId),
        readAccessibleComputerIds(db, subject),
        db
            .select({ id: computersTable.id, inventory: computersTable.reportedInventory })
            .from(computersTable)
            .where(eq(computersTable.serverId, serverId)),
    ]);
    const chrome = await Promise.all(
        devices
            .filter(({ id }) => allowed.has(id) && (!rule || rule.computerId === id))
            .map(async ({ id, inventory }) => ({
                computer: id,
                name: inventory?.name,
                default: id === (rule?.computerId ?? agent.computerId),
                status: await chromeStatus(connections, id),
            }))
    );
    const inventory = {
        'Haus browser':
            host && JSON.stringify(host.domains) === JSON.stringify(rule?.domains ?? [])
                ? 'available'
                : 'unavailable',
        chrome,
        restrictions: rule ? { domains: rule.domains, computer: rule.computerId } : null,
    };
    return {
        type: 'invocation-result',
        agentId,
        runId,
        seq,
        toolCallId,
        outcome: 'completed',
        truncated: false,
        output: { kind: 'text', text: JSON.stringify(inventory) },
    } satisfies InvocationResultFrame;
}
