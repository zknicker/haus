import type { Agent, AgentTurn, IssueListItem } from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import {
    librarySortOrder,
    readArtifactLibrarySort,
} from '../../features/artifacts/library-sort.ts';
import type { hausTrpc } from '../../lib/haus-server.tsx';
import type { IdleRead } from '../../lib/idle-reads.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { artifactFolderPreviewsInput } from '../artifacts/use-artifact-folder-previews.ts';
import { artifactLibraryQueryOptions } from '../artifacts/use-artifact-library.ts';
import { serverTurnsQueryOptions } from '../members/use-server-turns.ts';
import { preloadSettledTurnJournal } from '../members/use-settled-turn-journal.ts';

export interface PageReadsContext {
    canOperate: boolean;
    isOwner: boolean;
    queryClient: QueryClient;
    serverId: string;
    utils: ReturnType<typeof hausTrpc.useUtils>;
}

const policy = queryPolicy.syncedSnapshot;
const recentIssueCount = 8;

export function mainPageReads({ canOperate, queryClient, serverId, utils }: PageReadsContext) {
    const input = { serverId };
    const drive = { creator: null, folder: '', kind: 'all' } as const;
    return [
        {
            key: 'issue.list',
            read: async () => {
                await utils.issue.list.prefetch(input, policy);
                const issues = utils.issue.list.getData(input) ?? [];
                await Promise.all(
                    newestIssues(issues).map(({ code }) =>
                        utils.issue.get.prefetch({ code, serverId }, policy)
                    )
                );
            },
        },
        { key: 'issue.activity', read: () => utils.issue.activity.prefetch(input, policy) },
        { key: 'member.list', read: () => utils.member.list.prefetch(input, policy) },
        { key: 'project.list', read: () => utils.project.list.prefetch(input, policy) },
        { key: 'taskLabel.list', read: () => utils.taskLabel.list.prefetch(input, policy) },
        {
            key: 'artifact.list',
            read: () =>
                queryClient.prefetchInfiniteQuery(
                    artifactLibraryQueryOptions(utils, serverId, {
                        ...drive,
                        query: '',
                        sort: librarySortOrder(readArtifactLibrarySort()),
                    })
                ),
        },
        {
            key: 'artifact.previews',
            read: () =>
                utils.artifact.list.prefetch(artifactFolderPreviewsInput(serverId, drive), policy),
        },
        {
            key: 'agent.serverTurns',
            read: async () => {
                const options = serverTurnsQueryOptions(utils, serverId);
                await Promise.all([
                    queryClient.prefetchInfiniteQuery(options),
                    utils.agent.list.prefetch(input, policy),
                ]);
                const pages = queryClient.getQueryData(options.queryKey)?.pages ?? [];
                const opened = newestListedTurn(
                    utils.agent.list.getData(input) ?? [],
                    pages.flatMap((page) => page.turns)
                );
                if (canOperate && opened) {
                    const { agentId, runId } = opened;
                    await preloadSettledTurnJournal(utils, { agentId, runId, serverId });
                }
            },
        },
        { key: 'stats.live', read: () => utils.stats.live.prefetch(input, policy) },
        { key: 'task.list', read: () => utils.task.list.prefetch(input, policy) },
    ] satisfies IdleRead[];
}

function newestListedTurn(agents: readonly Agent[], turns: readonly AgentTurn[]) {
    return agents
        .flatMap((agent) => turns.filter((turn) => turn.agentId === agent.id))
        .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt))
        .at(0);
}

function newestIssues(issues: readonly IssueListItem[]) {
    return [...issues]
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
        .slice(0, recentIssueCount);
}

export function settingsPageReads({ canOperate, isOwner, serverId, utils }: PageReadsContext) {
    const input = { serverId };
    return [
        { key: 'server.settings', read: () => utils.server.settings.prefetch(input, policy) },
        { key: 'mcp.list', read: () => utils.mcp.list.prefetch(input, policy) },
        { key: 'chat.listArchived', read: () => utils.chat.listArchived.prefetch(input, policy) },
        ...(canOperate
            ? [
                  {
                      key: 'computer.list',
                      read: async () => {
                          await utils.computer.list.prefetch(input, policy);
                          const computers = utils.computer.list.getData(input) ?? [];
                          await Promise.all(
                              computers.map(({ id: computerId }) =>
                                  utils.computer.repos.prefetch({ computerId, serverId }, policy)
                              )
                          );
                      },
                  },
                  {
                      key: 'modelConnections.list',
                      read: () => utils.modelConnections.list.prefetch(input, policy),
                  },
              ]
            : []),
        ...(isOwner
            ? [
                  {
                      key: 'imageGenerationSettings.get',
                      read: () => utils.imageGenerationSettings.get.prefetch(input, policy),
                  },
              ]
            : []),
    ] satisfies IdleRead[];
}
