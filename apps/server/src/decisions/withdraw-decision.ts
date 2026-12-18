import type { AgentDecisionWithdrawReceipt } from '@haus/api';
import { and, eq, ilike, sql } from 'drizzle-orm';
import { targetForChat } from '../agent-api/message-view.ts';
import { escapeLike } from '../agent-api/resolve-target.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import { clearIssueWaitForDecision } from '../issues/issue-waits.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { DecisionClosedError, DecisionNotFoundError } from './decision-errors.ts';
import { prepareDecisionEvent } from './decision-events.ts';
import type { DecisionRow } from './decision-shape.ts';
import { toDecision } from './decision-shape.ts';

export class DecisionAlreadyClosedError extends DecisionClosedError {
    readonly nextAction: string;

    constructor(row: DecisionRow, target: string) {
        super(`That Decision was already ${closedOutcome(row)}.`);
        this.name = 'DecisionAlreadyClosedError';
        this.nextAction =
            row.status === 'answered'
                ? `Its answer is the inline reply to it; run haus message read --target "${target}" to see it.`
                : 'If the choice still matters, ask again with haus decision ask.';
    }
}

export async function withdrawDecision(
    db: HausDatabase,
    runner: ResolvedRunner,
    messageId: string
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        const matches = await tx
            .select()
            .from(decisionsTable)
            .where(
                and(
                    eq(decisionsTable.serverId, runner.serverId),
                    eq(decisionsTable.askerAgentId, runner.agentId),
                    messageId.startsWith('msg_')
                        ? eq(decisionsTable.messageId, messageId)
                        : ilike(decisionsTable.messageId, `msg_${escapeLike(messageId)}%`)
                )
            )
            .limit(2);
        const [found] = matches;
        if (!found || matches.length > 1) {
            throw new DecisionNotFoundError();
        }
        const [withdrawn] = await tx
            .update(decisionsTable)
            .set({ closedAt: sql`now()`, status: 'withdrawn' })
            .where(
                and(
                    eq(decisionsTable.serverId, runner.serverId),
                    eq(decisionsTable.id, found.id),
                    eq(decisionsTable.status, 'open')
                )
            )
            .returning();
        if (!withdrawn) {
            throw new DecisionAlreadyClosedError(
                found,
                await targetForChat(tx, runner.serverId, found.chatId)
            );
        }
        const receipt: AgentDecisionWithdrawReceipt = {
            decision: toDecision(withdrawn),
            target: await targetForChat(tx, runner.serverId, withdrawn.chatId),
        };
        const updates = await clearIssueWaitForDecision(tx, {
            serverId: runner.serverId,
            decisionId: withdrawn.id,
        });
        return { events: [prepareDecisionEvent(withdrawn, 'closed'), ...updates], receipt };
    });
}

function closedOutcome(row: DecisionRow) {
    if (row.status !== 'closed') {
        return row.status;
    }
    if (row.closeReason === 'addressee_left') {
        return 'closed: the person it asked left the Server';
    }
    if (row.closeReason === 'asker_retired') {
        return 'closed: its asker was retired';
    }
    return 'closed: its chat was archived or deleted';
}
