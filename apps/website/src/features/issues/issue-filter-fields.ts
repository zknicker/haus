import * as React from 'react';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { useTaskLabels } from '../../hooks/servers/use-task-labels.ts';
import type { FilterField } from '../page-header/filter-chips.ts';
import { unassignedKey, useIssueAssigneeChoices } from './issue-actor.ts';
import {
    issuePriorityLabels,
    issuePriorityOrder,
    issueStateLabels,
    issueStateOrder,
} from './issue-state.ts';
import type { IssueView } from './issues-page-model.ts';

export function useIssueFilterFields(serverId: string, view: IssueView) {
    const projects = useProjects(serverId).data;
    const people = useIssueAssigneeChoices(serverId);
    const labels = useTaskLabels(serverId).data;
    return React.useMemo(() => {
        const fields: FilterField[] = [
            {
                id: 'project',
                label: 'Project',
                options: (projects ?? []).map((project) => ({
                    label: project.name,
                    value: project.chatId,
                })),
            },
            ...(view === 'assigned'
                ? []
                : [
                      {
                          id: 'assignee' as const,
                          label: 'Assignee',
                          options: [
                              { label: 'Unassigned', value: unassignedKey },
                              ...people.map((person) => ({
                                  label: person.label,
                                  value: person.key,
                              })),
                          ],
                      },
                  ]),
            {
                id: 'status',
                label: 'Status',
                options: issueStateOrder.map((state) => ({
                    label: issueStateLabels[state],
                    value: state,
                })),
            },
            {
                id: 'priority',
                label: 'Priority',
                options: issuePriorityOrder.map((priority) => ({
                    label: issuePriorityLabels[priority],
                    value: priority,
                })),
            },
            {
                id: 'label',
                label: 'Label',
                options: (labels ?? []).map((label) => ({ label: label.name, value: label.id })),
            },
        ];
        return fields;
    }, [labels, people, projects, view]);
}
