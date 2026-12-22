import { type IssueListInput, openIssueStates } from '@haus/api';
import type { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { driveFolderFilesInput } from '../artifacts/use-drive-folder-files.ts';
import { crewTaskListInput } from '../tasks/use-captain-crew.ts';

export function captainDriveFolder(handle: string) {
    return `agents/${handle}`;
}

export function captainIssueFilters(agentId: string) {
    const captain = { agentId, kind: 'captain' } as const;
    return {
        assigned: { assignee: captain },
        assignedOpen: { assignee: captain, states: [...openIssueStates] },
        filed: { creator: captain, states: [...openIssueStates] },
    } satisfies Record<string, Omit<IssueListInput, 'serverId'>>;
}

export function preloadCaptainPanelReads({
    agentId,
    canOperate,
    serverId,
    utils,
}: {
    agentId: string;
    canOperate: boolean;
    serverId: string;
    utils: ReturnType<typeof hausTrpc.useUtils>;
}) {
    const policy = queryPolicy.syncedSnapshot;
    const agent = { agentId, serverId };
    const handle = utils.agent.list
        .getData({ serverId })
        ?.find((candidate) => candidate.id === agentId)?.handle;
    return Promise.all([
        utils.agent.get.prefetch(agent, policy),
        utils.claim.list.prefetch({ serverId }, policy),
        utils.task.list.prefetch(crewTaskListInput(serverId), policy),
        ...Object.values(captainIssueFilters(agentId)).map((filters) =>
            utils.issue.list.prefetch({ ...filters, serverId }, policy)
        ),
        handle
            ? utils.artifact.list.prefetch(
                  driveFolderFilesInput(serverId, captainDriveFolder(handle)),
                  policy
              )
            : undefined,
        ...(canOperate
            ? [
                  utils.reminder.list.prefetch(agent, policy),
                  utils.trigger.list.prefetch(agent, policy),
              ]
            : []),
    ]);
}
