import type { TaskDetail } from '@haus/api';
import * as React from 'react';
import { useIssueList } from '../../hooks/issues/use-issue-list.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { computerHealthLabel, computerLabel } from '../computers/presentation.ts';

export function useMachineLabels(serverId: string) {
    const computers = useComputers(serverId).data;
    return React.useMemo(
        () => new Map((computers ?? []).map((computer) => [computer.id, computerLabel(computer)])),
        [computers]
    );
}

export function useTaskMachineLabel({
    computerId,
    serverId,
}: Pick<TaskDetail, 'computerId' | 'serverId'>) {
    const computers = useComputers(serverId).data;
    if (!computers) {
        return null;
    }
    const computer = computers.find(({ id }) => id === computerId);
    if (!computer) {
        return 'No Machine';
    }
    return computer.health === 'healthy'
        ? computerLabel(computer)
        : `${computerLabel(computer)} · ${computerHealthLabel(computer.health)}`;
}

export function useModelLabels(serverId: string) {
    const runtimes = useModelConnections(serverId).data?.runnerModels;
    const computers = useComputers(serverId).data;
    return React.useMemo(
        () =>
            new Map(
                [
                    ...(computers ?? []).flatMap(
                        (computer) => computer.reportedInventory?.runtimes ?? []
                    ),
                    ...(runtimes ?? []),
                ].flatMap((runtime) =>
                    runtime.models.map((model) => [model.id, model.label] as const)
                )
            ),
        [computers, runtimes]
    );
}

export function useModelLabelsLoaded(serverId: string) {
    const runtimes = useModelConnections(serverId);
    const computers = useComputers(serverId);
    return !(runtimes.isPending || computers.isPending);
}

export function useTaskIssueCodes(serverId: string) {
    const list = useIssueList(serverId, {});
    const issues = list.data;
    const failed = list.error !== null;
    return React.useMemo(() => {
        if (!(issues || failed)) {
            return null;
        }
        const codes = new Map<string, readonly string[]>();
        for (const issue of issues ?? []) {
            for (const taskId of issue.taskIds) {
                codes.set(taskId, [...(codes.get(taskId) ?? []), issue.code]);
            }
        }
        return codes;
    }, [failed, issues]);
}
