import { EXECUTION_OUTLINES_MAX_RUNS } from '@haus/api';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { serverRouteModules } from '../../routes/app/server-route-modules.ts';
import { agentTurnsInput } from '../members/use-agent-turns.ts';
import { preloadSettledTurnJournal } from '../members/use-settled-turn-journal.ts';
import { preloadChatReads } from '../servers/use-preload-chat.ts';
import { mergeTaskRuns } from './task-runs.ts';
import { taskRunOutlinesQueryOptions } from './use-task-run-outlines.ts';

export interface TaskToPreload {
    agentId: string | null;
    chatId: string | null;
    shortId: string;
}

interface TaskPreload {
    queryClient: QueryClient;
    serverId: string;
    task: TaskToPreload;
    utils: ReturnType<typeof hausTrpc.useUtils>;
}

export function usePreloadTask(serverId: string, taskId: string) {
    const utils = hausTrpc.useUtils();
    const queryClient = useQueryClient();

    return React.useCallback(() => {
        serverRouteModules.task.preload();
        const task = utils.task.listActive
            .getData({ serverId })
            ?.find((candidate) => candidate.id === taskId);
        if (task) {
            void preloadTaskReads({ queryClient, serverId, task, utils });
        }
    }, [queryClient, serverId, taskId, utils]);
}

export function preloadTaskReads(preload: TaskPreload) {
    const { queryClient, serverId, task, utils } = preload;
    return Promise.all([
        utils.task.get.prefetch({ serverId, shortId: task.shortId }, queryPolicy.syncedSnapshot),
        task.chatId
            ? preloadChatReads({ chatId: task.chatId, queryClient, serverId, utils })
            : undefined,
        task.agentId
            ? utils.agent.context.prefetch(
                  { agentId: task.agentId, serverId },
                  queryPolicy.syncedSnapshot
              )
            : undefined,
        preloadTaskRuns(preload),
    ]);
}

async function preloadTaskRuns({ queryClient, serverId, task: { agentId }, utils }: TaskPreload) {
    if (!agentId) {
        return;
    }
    const input = agentTurnsInput(serverId, agentId);
    await utils.agent.turns.prefetch(input, queryPolicy.syncedSnapshot);
    const runs = mergeTaskRuns({
        activeRunId: null,
        settlingRunId: null,
        turns: utils.agent.turns.getData(input) ?? [],
    });
    const runIds = runs.map((run) => run.runId);
    const newest = runs.at(-1);
    if (newest?.status === 'failed') {
        void preloadSettledTurnJournal(utils, { agentId, runId: newest.runId, serverId });
    }
    if (runIds.length > 0) {
        await queryClient.prefetchQuery(
            taskRunOutlinesQueryOptions({
                agentId,
                queryClient,
                runIds: runIds.slice(-EXECUTION_OUTLINES_MAX_RUNS),
                serverId,
                utils,
            })
        );
    }
}
