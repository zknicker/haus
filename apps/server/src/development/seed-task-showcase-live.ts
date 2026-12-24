import { and, eq } from 'drizzle-orm';
import { startRun } from '../agent-delivery/run-start.ts';
import { ensureDeliveryState, markAccepted, readDeliveryState } from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentExecutionJournalsTable, agentsTable } from '../postgres/schema.ts';
import { appendServerAgentActivity } from '../server-agents/agent-activity.ts';
import { edit, grep, read, shell, think } from './seed-task-showcase-calls.ts';
import { type ShowcaseAgent, uploadShowcaseJournal } from './seed-task-showcase-runs.ts';
import { journalRecords } from './seed-task-showcase-steps.ts';

const draftStore = 'apps/website/src/features/servers/chat/composer-drafts.ts';

const liveSteps = [
    think(
        1,
        6,
        'Where the draft goes',
        'The composer keys its draft by chat id, but the Task page remounts the composer with a fresh key on every switch. The draft is written on blur, and a switch never blurs, so the last keystrokes are lost. I should confirm the write path before changing the key.'
    ),
    read(8, draftStore, 'export function useComposerDraft(chatId: string) {\n  …\n}'),
    read(10, 'apps/website/src/features/tasks/task-page.tsx', '<ChatComposer key={task.id} …/>'),
    read(12, 'apps/website/src/features/servers/chat/chat-composer.tsx', 'onBlur={saveDraft}'),
    grep(
        15,
        'saveDraft',
        'apps/website/src',
        'apps/website/src/features/servers/chat/chat-composer.tsx:88:    onBlur={saveDraft}'
    ),
    edit(
        31,
        draftStore,
        'onBlur: saveDraft',
        'onChange: (text) => scheduleDraftSave(chatId, text)'
    ),
    shell(
        34,
        24,
        'bun test apps/website/src/features/servers/chat',
        '41 pass\n0 fail\nRan 41 tests across 9 files. [2.31s]'
    ),
    shell(62, null, 'bun run typecheck'),
];

const liveLead = 80;

export async function armShowcaseLiveRun(tx: HausDatabase, agent: ShowcaseAgent, now: number) {
    await ensureDeliveryState(tx, agent);
    const state = await readDeliveryState(tx, agent.agentId);
    if (!state || state.activeRunId) {
        return;
    }
    const [row] = await tx
        .select({ reasoningEffort: agentsTable.desiredReasoningEffort })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, agent.serverId), eq(agentsTable.id, agent.agentId)));
    if (!row) {
        throw new Error('The live showcase Task lost its Agent.');
    }
    await tx
        .delete(agentExecutionJournalsTable)
        .where(
            and(
                eq(agentExecutionJournalsTable.serverId, agent.serverId),
                eq(agentExecutionJournalsTable.agentId, agent.agentId)
            )
        );
    const runId = createOpaqueId('run');
    const startedAt = now - liveLead * 1000;
    await uploadShowcaseJournal(tx, agent, {
        records: journalRecords({
            end: { status: 'running' },
            runId,
            startedAt,
            steps: liveSteps,
        }),
        runId,
        startedAt,
    });
    await startRun(tx, {
        agentId: agent.agentId,
        chatId: agent.chatId,
        computerId: agent.computerId,
        modelId: agent.modelId,
        reasoningEffort: row.reasoningEffort,
        runId,
        runtimeId: agent.runtimeId,
        serverId: agent.serverId,
    });
    await markAccepted(tx, { agentId: agent.agentId, runId });
    await appendServerAgentActivity(tx, {
        agentId: agent.agentId,
        category: 'starting_work',
        phase: 'started',
        runId,
        serverId: agent.serverId,
    });
}
