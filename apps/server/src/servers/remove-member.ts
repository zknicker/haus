import {
    requiresSlugConfirmation,
    resolveServerMemberAuthority,
    type ServerMemberAction,
} from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import { closeOpenDecisions } from '../decisions/close-open-decisions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { serverMembershipsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { handCaptainsToServerOwner } from '../server-agents/captain-owner.ts';
import type { HausUser } from '../users/haus-user.ts';
import {
    findCurrentMembership,
    isLastOwner,
    ServerConfirmationError,
    ServerMemberAuthorityError,
    ServerMemberNotFoundError,
} from './member-access.ts';
import { clearPersonalWork } from './member-personal-work.ts';
import { requireServerMembership } from './server-access.ts';
import { lockServerRow } from './server-lock.ts';

export interface RemovedServerMember {
    departedChatIds: string[];
    decisionEvents: PreparedRealtimeEvent[];
    serverId: string;
    userId: string;
}

export interface RemoveServerMemberInput {
    confirmation: string;
    serverId: string;
    userId?: string;
}

export async function removeServerMember(
    db: HausDatabase,
    member: HausUser | null,
    input: RemoveServerMemberInput
): Promise<RemovedServerMember> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);

        const server = await requireServerMembership(tx, member, input.serverId);

        if (!member) {
            throw new Error('A Server member is required to change membership.');
        }

        const targetUserId = input.userId ?? member.id;
        const isLeaving = input.userId === undefined;
        const target = await findCurrentMembership(tx, server.id, targetUserId);

        if (!target) {
            throw new ServerMemberNotFoundError();
        }

        const action: ServerMemberAction = isLeaving ? { kind: 'leave' } : { kind: 'remove' };
        const decision = resolveServerMemberAuthority({
            action,
            actorRole: server.role,
            actorUserId: member.id,
            targetIsLastOwner: await isLastOwner(tx, server.id, target),
            targetRole: target.role,
            targetUserId: target.userId,
        });

        if (!decision.allowed) {
            throw new ServerMemberAuthorityError(decision.reason);
        }

        if (requiresSlugConfirmation(action, target.role) && input.confirmation !== server.slug) {
            throw new ServerConfirmationError(server.slug);
        }

        await tx
            .update(serverMembershipsTable)
            .set({ revokedAt: sql`now()` })
            .where(
                and(
                    eq(serverMembershipsTable.serverId, server.id),
                    eq(serverMembershipsTable.userId, target.userId)
                )
            );

        await handCaptainsToServerOwner(tx, { serverId: server.id, userId: target.userId });
        const departedChatIds = await clearPersonalWork(tx, server.id, target.userId);
        const decisionEvents = await closeOpenDecisions(tx, server.id, {
            addresseeUserId: target.userId,
            reason: 'addressee_left',
        });

        return { decisionEvents, departedChatIds, serverId: server.id, userId: target.userId };
    });
}
