import {
    agentTaskArchiveInputSchema,
    agentTaskRenameInputSchema,
    agentTaskStartInputSchema,
    formatTaskTarget,
} from '@haus/api';
import type { FastifyInstance } from 'fastify';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import { archiveTask, unarchiveTask } from '../tasks/task-archive.ts';
import { findTaskByRef } from '../tasks/task-list.ts';
import { renameTaskAsAgent } from '../tasks/task-rename.ts';
import { startCrewTask } from '../tasks/task-start.ts';
import type { TaskWriteResult } from '../tasks/task-write-result.ts';
import { agentActor } from './task-refs.ts';
import { agentTaskWrite, withImplicitVersion } from './task-route-shell.ts';
import { holdTaskStart, resolveTaskStartRequest } from './task-start-hold.ts';

export function registerAgentTaskPlaceRoutes(
    app: FastifyInstance,
    options: {
        agentDelivery: AgentDelivery;
        catalog: AgentModelCatalog;
        commit: (runner: ResolvedRunner, result: TaskWriteResult) => Promise<unknown>;
        db: HausDatabase;
    }
) {
    const { agentDelivery, commit, db } = options;

    agentTaskWrite(
        app,
        db,
        { body: agentTaskStartInputSchema, path: '/api/agent/tasks/start' },
        async (runner, input) => {
            const { request, targetChatId } = await resolveTaskStartRequest(db, runner, input);
            const started = await startCrewTask(
                db,
                { agentDelivery, catalog: options.catalog },
                {
                    agentId: runner.agentId,
                    hold: (tx, chatId, start) => holdTaskStart(tx, runner, chatId, start),
                    request,
                    runId: runner.runId,
                    serverId: runner.serverId,
                    targetChatId,
                }
            );
            if (started.kind === 'held') {
                return { ...started.held, state: 'held' };
            }
            return {
                state: 'started',
                target: formatTaskTarget(started.result.task.shortId),
                task: await commit(runner, started.result),
            };
        }
    );

    agentTaskWrite(
        app,
        db,
        { body: agentTaskArchiveInputSchema, path: '/api/agent/tasks/archive' },
        async (runner, input) => {
            const { serverId } = runner;
            const task = await findTaskByRef(db, { ref: input.task, serverId });
            await requireTaskInLane(db, runner, task.chatId);
            const result = await withImplicitVersion(
                input.expectedVersion,
                async () => (await findTaskByRef(db, { ref: input.task, serverId })).version,
                (expectedVersion) =>
                    archiveTask(db, agentActor(runner), agentDelivery, {
                        expectedVersion,
                        serverId,
                        taskId: task.id,
                    })
            );
            return { task: await commit(runner, result) };
        }
    );

    agentTaskWrite(
        app,
        db,
        { body: agentTaskArchiveInputSchema, path: '/api/agent/tasks/unarchive' },
        async (runner, input) => {
            const { serverId } = runner;
            const task = await findTaskByRef(db, { ref: input.task, serverId });
            await requireTaskInLane(db, runner, task.chatId);
            const result = await unarchiveTask(db, agentActor(runner), {
                expectedVersion: input.expectedVersion ?? task.version,
                serverId,
                taskId: task.id,
            });
            return { task: await commit(runner, result) };
        }
    );

    agentTaskWrite(
        app,
        db,
        { body: agentTaskRenameInputSchema, path: '/api/agent/tasks/rename' },
        async (runner, input) => {
            const { agentId, serverId } = runner;
            const task = await findTaskByRef(db, { ref: input.task, serverId });
            await requireTaskInLane(db, runner, task.chatId);
            const result = await renameTaskAsAgent(db, {
                agentId,
                replace: input.replace ?? false,
                serverId,
                taskId: task.id,
                title: input.title,
            });
            return { task: await commit(runner, result) };
        }
    );
}

async function requireTaskInLane(db: HausDatabase, runner: ResolvedRunner, chatId: null | string) {
    if (chatId) {
        await requireAgentPostsInLane(db, { ...runner, chatId });
    }
}
