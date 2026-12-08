import type { AgentExecutionOutline, ExecutionJournalUploadRecord } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentTurnsTable, chatMessagesTable, chatsTable } from '../postgres/schema.ts';
import { ingestExecutionJournalFrame } from '../server-agents/execution-journal-ingest.ts';
import {
    journalOutline,
    journalRecords,
    type ShowcaseEnd,
    type ShowcaseStep,
    turnActivity,
} from './seed-task-showcase-steps.ts';

export interface ShowcaseRun {
    readonly end: Exclude<ShowcaseEnd, { status: 'running' }>;
    readonly kind: 'run';
    readonly minutesAgo: number;
    readonly replies?: readonly ShowcaseReply[];
    readonly steps: readonly ShowcaseStep[];
    readonly summary: string;
}

export interface ShowcaseReply {
    readonly at: number;
    readonly attachment?: true;
    readonly content: string;
}

export interface ShowcaseNote {
    readonly content: string;
    readonly kind: 'owner';
    readonly minutesAgo: number;
}

export type ShowcaseEntry = ShowcaseNote | ShowcaseRun;

export interface ShowcaseAgent {
    readonly agentId: string;
    readonly chatId: string;
    readonly computerId: string;
    readonly modelId: string;
    readonly runtimeId: string;
    readonly serverId: string;
    readonly userId: string;
}

export async function writeShowcaseTimeline(
    tx: HausDatabase,
    agent: ShowcaseAgent,
    entries: readonly ShowcaseEntry[],
    now: number
) {
    const messages: (typeof chatMessagesTable.$inferInsert)[] = [];
    let attachmentMessageId: string | null = null;
    const message = (input: {
        author: { authorAgentId: string } | { authorUserId: string };
        content: string;
        createdAt: Date;
        runId?: string;
    }) => {
        const id = createOpaqueId('msg');
        const sequence = messages.length + 1;
        messages.push({
            ...input.author,
            chatId: agent.chatId,
            content: input.content,
            createdAt: input.createdAt,
            id,
            nonce: `dev-${agent.chatId}-${sequence}`,
            replyRootMessageId: id,
            ...(input.runId ? { runId: input.runId } : {}),
            sequence,
            serverId: agent.serverId,
        });
        return id;
    };
    for (const entry of entries) {
        const startedAt = now - entry.minutesAgo * 60_000;
        if (entry.kind === 'owner') {
            message({
                author: { authorUserId: agent.userId },
                content: entry.content,
                createdAt: new Date(startedAt),
            });
            continue;
        }
        const runId = createOpaqueId('run');
        await writeSettledRun(tx, agent, { ...entry, runId, startedAt });
        for (const reply of entry.replies ?? []) {
            const id = message({
                author: { authorAgentId: agent.agentId },
                content: reply.content,
                createdAt: new Date(startedAt + reply.at * 1000),
                runId,
            });
            attachmentMessageId = reply.attachment ? id : attachmentMessageId;
        }
    }
    if (messages.length > 0) {
        await tx.insert(chatMessagesTable).values(messages);
        await tx
            .update(chatsTable)
            .set({
                lastActivityAt: messages.at(-1)?.createdAt ?? new Date(now),
                lastMessageSequence: messages.length,
            })
            .where(and(eq(chatsTable.serverId, agent.serverId), eq(chatsTable.id, agent.chatId)));
    }
    return { attachmentMessageId };
}

export async function uploadShowcaseJournal(
    tx: HausDatabase,
    agent: Pick<ShowcaseAgent, 'agentId' | 'computerId' | 'serverId'>,
    run: {
        outline?: AgentExecutionOutline;
        records: readonly ExecutionJournalUploadRecord[];
        runId: string;
        startedAt: number;
    }
) {
    const outcome = await ingestExecutionJournalFrame(tx, {
        frame: {
            agentId: agent.agentId,
            ...(run.outline ? { outline: run.outline } : {}),
            records: run.records.map((record, index) => ({ record, sequence: index + 1 })),
            runId: run.runId,
            runStartedAt: new Date(run.startedAt).toISOString(),
            type: 'agent-execution-journal-records',
        },
        writer: { computerId: agent.computerId, kind: 'computer', serverId: agent.serverId },
    });
    if (outcome.status !== 'stored') {
        throw new Error(`The Task showcase journal for ${run.runId} was refused.`);
    }
}

async function writeSettledRun(
    tx: HausDatabase,
    agent: ShowcaseAgent,
    run: ShowcaseRun & { runId: string; startedAt: number }
) {
    const shape = { end: run.end, runId: run.runId, startedAt: run.startedAt, steps: run.steps };
    await uploadShowcaseJournal(tx, agent, {
        outline: journalOutline(shape),
        records: journalRecords(shape),
        runId: run.runId,
        startedAt: run.startedAt,
    });
    const endedAt = new Date(run.startedAt + run.end.seconds * 1000);
    const messageCount = run.replies?.length ?? 0;
    await tx.insert(agentTurnsTable).values({
        activity: turnActivity(run.steps, run.end),
        agentId: agent.agentId,
        cacheReadTokens: 21_300,
        computerId: agent.computerId,
        endedAt,
        failureKind: run.end.status === 'failed' ? run.end.failureKind : null,
        id: createOpaqueId('atn'),
        inputTokens: 16_800 + run.steps.length * 900,
        messageCount,
        modelId: agent.modelId,
        outputProduced: messageCount > 0,
        outputTokens: 900 + run.steps.length * 140,
        reportedAt: endedAt,
        runId: run.runId,
        runtimeId: agent.runtimeId,
        serverId: agent.serverId,
        startedAt: new Date(run.startedAt),
        status: run.end.status,
        summary: run.summary,
        tokenUsageReported: true,
        totalTokens: 38_000 + run.steps.length * 1040,
    });
}
