import type { AgentTurnSummary } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import {
    runLivenessClaimEvents,
    settleAgentBackgroundClaims,
} from '../claims/background-claims.ts';
import { revokeRunnerCredentialsForRun } from '../computers/runner-credentials.ts';
import { settleMemoryTidyFailure } from '../memory-tidy/memory-tidy-failure.ts';
import { memoryTidyCauseOf, queueMemoryTidy } from '../memory-tidy/memory-tidy-queue.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentMessageDraftsTable, agentsTable } from '../postgres/schema.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { settleCrewTurn } from '../tasks/crew-finish.ts';
import { readTurnSteerer, type TaskRun } from '../tasks/task-steerer.ts';
import { prepareTurnFailedEvent } from '../tasks/task-turn-settled.ts';
import { settleAgentChain } from './chain-budget.ts';
import { advanceSeenForRun } from './cursors.ts';
import { rotateDeferredConfiguration } from './deferred-configuration.ts';
import { readAgentDispatchConfig } from './dispatch-config.ts';
import * as failureHold from './failure-hold.ts';
import { endRunRecord, prepareLastTextEvents } from './run-end.ts';
import { recordSessionRotation } from './session-rotation.ts';
import * as store from './store.ts';
import { attachSummaryVisibility } from './summary-visibility.ts';
import { queueTurnContinuation, turnCutCause } from './turn-cut.ts';

interface SettlingRun {
    serverId: string;
    state: store.AgentDeliveryRow;
    summary: AgentTurnSummary;
}

export async function recoverSessionResume(
    tx: HausDatabase,
    { serverId, state, summary }: SettlingRun
) {
    await revokeRunnerCredentialsForRun(tx, {
        agentId: summary.agentId,
        runId: summary.runId,
        serverId,
    });
    await store.requeueInboxItemsForRun(tx, {
        agentId: summary.agentId,
        runId: summary.runId,
    });
    await store.clearInboxNotices(tx, {
        agentId: summary.agentId,
        runId: summary.runId,
    });
    const activity = await appendServerAgentActivity(tx, {
        agentId: summary.agentId,
        category: 'working',
        phase: 'failed',
        runId: summary.runId,
        serverId,
    });
    const run = { agentId: summary.agentId, runId: summary.runId, serverId };
    const claimEvents = await runLivenessClaimEvents(tx, run);
    const lastText = await endRunRecord(tx, run);
    const runEvents = [...claimEvents, ...(await prepareLastTextEvents(tx, lastText))];
    const [rotated] = await tx
        .update(agentsTable)
        .set({
            sessionGeneration: sql`${agentsTable.sessionGeneration} + 1`,
            sessionResetKind: 'session',
        })
        .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, summary.agentId)))
        .returning({ sessionGeneration: agentsTable.sessionGeneration });
    if (!rotated) {
        throw new Error('The Agent recovery session could not be rotated.');
    }
    await tx
        .delete(agentMessageDraftsTable)
        .where(eq(agentMessageDraftsTable.agentId, summary.agentId));
    await failureHold.clearDeliveryFailures(tx, summary.agentId);
    const config = await readAgentDispatchConfig(tx, summary.agentId);
    await recordSessionRotation(tx, {
        agentId: summary.agentId,
        generation: rotated.sessionGeneration,
        reason: 'recovery',
        serverId,
    });
    return { activity, chatId: state.activeRunChatId, runEvents, config };
}

export async function settleRun(tx: HausDatabase, run: SettlingRun) {
    const { serverId, state, summary } = run;
    const taskRun: TaskRun = { agentId: summary.agentId, runId: summary.runId, serverId };
    await attachSummaryVisibility(tx, state, summary.visibleMessages);
    const steerer = await readTurnSteerer(tx, taskRun);
    const { claimEvents, lastText, ...settled } = await settleRunRecords(tx, run);
    const tidyCause = memoryTidyCauseOf(summary);
    if (tidyCause) {
        await queueMemoryTidy(tx, { agentId: summary.agentId, cause: tidyCause, serverId });
    }
    const crewFinish = await settleCrewTurn(tx, {
        ...taskRun,
        failureReason: summary.failureReason,
        status: summary.status,
        steerer,
    });
    const turnFailed = settled.gaveUp ? await prepareTurnFailedEvent(tx, taskRun, steerer) : null;
    const told = turnFailed && steerer?.kind === 'user' ? [steerer.userId] : [];
    const runEvents = [...claimEvents, ...(await prepareLastTextEvents(tx, lastText, told))];
    return { ...settled, crewFinish, runEvents, turnFailed };
}

async function settleRunRecords(tx: HausDatabase, { serverId, state, summary }: SettlingRun) {
    const runScope = {
        agentId: summary.agentId,
        runId: summary.runId,
        serverId,
    };
    const chatId = state.activeRunChatId;
    await revokeRunnerCredentialsForRun(tx, {
        agentId: summary.agentId,
        runId: summary.runId,
        serverId,
    });
    if (summary.status === 'completed') {
        const completedRows = await store.listInboxItemsForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
        });
        const budgetRows =
            completedRows.length > 0 || !summary.outputProduced
                ? completedRows
                : await store.listOfferedItemsForRun(tx, {
                      agentId: summary.agentId,
                      runId: summary.runId,
                  });
        await advanceSeenForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
            serverId,
        });
        await store.markInboxItemsSeenForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
        });
        await store.releaseUnservedTypedItems(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
            serverId,
        });
        await failureHold.clearDeliveryFailures(tx, summary.agentId);
        await settleAgentChain(tx, summary.agentId, budgetRows, state.agentChainTurns);
        const activity = await appendServerAgentActivity(tx, {
            agentId: summary.agentId,
            category: 'working',
            phase: 'completed',
            runId: summary.runId,
            serverId,
        });
        const configuration = await rotateDeferredConfiguration(tx, {
            activeRunModelId: state.activeRunModelId,
            activeRunReasoningEffort: state.activeRunReasoningEffort,
            activeRunRuntimeId: state.activeRunRuntimeId,
            agentId: summary.agentId,
            serverId,
        });
        const claimEvents = await settleAgentBackgroundClaims(tx, runScope);
        const lastText = await endRunRecord(tx, runScope);
        return { activity, chatId, claimEvents, configuration, gaveUp: false, lastText };
    }
    const cause = turnCutCause(summary);
    // WARNING: requeueing a failed run that produced model-visible output re-triggers that output.
    if (summary.outputProduced) {
        await advanceSeenForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
            serverId,
        });
        await store.markInboxItemsSeenForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
        });
        await store.releaseUnservedTypedItems(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
            serverId,
        });
        if (cause) {
            await store.clearInboxNotices(tx, {
                agentId: summary.agentId,
                runId: summary.runId,
            });
        }
    } else {
        await store.requeueInboxItemsForRun(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
        });
        await store.clearInboxNotices(tx, {
            agentId: summary.agentId,
            runId: summary.runId,
        });
    }
    const activity = await appendServerAgentActivity(tx, {
        agentId: summary.agentId,
        category: 'working',
        phase: summary.status === 'interrupted' ? 'interrupted' : 'failed',
        runId: summary.runId,
        serverId,
    });
    const configuration = await rotateDeferredConfiguration(tx, {
        activeRunModelId: state.activeRunModelId,
        activeRunReasoningEffort: state.activeRunReasoningEffort,
        activeRunRuntimeId: state.activeRunRuntimeId,
        agentId: summary.agentId,
        serverId,
    });
    const claimEvents = await settleAgentBackgroundClaims(tx, runScope);
    const continues = summary.status === 'interrupted' && summary.outputProduced ? cause : null;
    const lastText = continues ? null : await endRunRecord(tx, runScope);
    if (continues) {
        await store.clearActiveRun(tx, summary.agentId);
    }
    if (await settleMemoryTidyFailure(tx, runScope)) {
        return {
            activity,
            chatId,
            claimEvents,
            configuration,
            gaveUp: false,
            lastText,
            memoryTidyFailed: true,
        };
    }
    const next =
        cause === 'update'
            ? state
            : await failureHold.recordTurnFailure(tx, runScope, state, {
                  failureCode: summary.failureCode,
                  failureFingerprint: summary.failureFingerprint,
                  failureKind: summary.failureKind,
              });
    if (continues) {
        await queueTurnContinuation(tx, runScope, continues);
    }
    const paused = state.pausedAt === null && next.pausedAt !== null;
    return {
        activity,
        chatId,
        claimEvents,
        configuration,
        gaveUp: summary.status === 'failed' && (summary.outputProduced || paused),
        lastText,
    };
}
