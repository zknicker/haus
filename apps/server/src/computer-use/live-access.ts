import type { LiveView } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { isAgentAllowedOn } from '../computer-access/agent-access.ts';
import { computerLabel } from '../computer-access/computer-facts.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';

export async function liveAccess(
    db: HausDatabase,
    member: HausUser | null,
    input: { computerId: string; serverId: string; agentId: string; surface: LiveView['surface'] }
) {
    if (!member) {
        return null;
    }
    await requireServerMembership(db, member, input.serverId);
    const [row] = await db
        .select({
            inventory: computersTable.reportedInventory,
            desktop: computersTable.computerUseEnabled,
            os: computersTable.operatingSystem,
        })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.id, input.computerId),
                eq(computersTable.attachedByUserId, member.id)
            )
        );
    if (!row || !(await isAgentAllowedOn(db, input))) {
        return null;
    }
    const desktop = row.desktop && row.os?.toLowerCase() === 'darwin';
    if (input.surface === 'desktop' && !desktop) {
        return null;
    }
    return {
        computerId: input.computerId,
        name: computerLabel({ id: input.computerId, name: row.inventory?.name }),
        desktop,
    };
}
