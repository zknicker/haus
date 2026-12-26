import * as React from 'react';
import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import type { FilterField } from '../page-header/filter-chips.ts';
import { taskStatusFilters } from './tasks-page-model.ts';
import { useMachineLabels, useModelLabels } from './use-task-facts.ts';

export function useTaskFilterFields(serverId: string) {
    const captains = useAgentAppearances(serverId);
    const machines = useMachineLabels(serverId);
    const projects = useProjects(serverId).data;
    const models = useModelLabels(serverId);
    return React.useMemo(() => {
        const fields: FilterField[] = [
            {
                id: 'project',
                label: 'Project',
                options: (projects ?? []).map((project) => ({
                    label: project.name,
                    value: project.id,
                })),
            },
            {
                id: 'captain',
                label: 'Captain',
                options: captains.map((captain) => ({
                    label: captain.displayName,
                    value: captain.id,
                })),
            },
            {
                id: 'machine',
                label: 'Machine',
                options: [...machines].map(([value, label]) => ({ label, value })),
            },
            {
                id: 'model',
                label: 'Model',
                options: [...models].map(([value, label]) => ({ label, value })),
            },
            { id: 'status', label: 'Agent activity', options: taskStatusFilters },
        ];
        return fields;
    }, [captains, machines, models, projects]);
}
