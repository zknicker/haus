import type { TaskDetail } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import {
    Asterisk02Icon,
    GitBranchIcon,
    LaptopIcon,
    SourceCodeSquareIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { useTaskCheckouts } from '../../../hooks/tasks/use-task-checkouts.ts';
import { useModelLabels, useTaskMachineLabel } from '../../tasks/use-task-facts.ts';
import { CaptainListGroup, useCaptainListCollapse } from '../captain-list.tsx';
import { TaskFactLabel } from './task-facts.tsx';

export function TaskSetup({ task }: { task: TaskDetail }) {
    const collapse = useCaptainListCollapse();
    const checkouts = useTaskCheckouts(task) ?? [];
    const machine = useTaskMachineLabel(task);
    const model = useModelLabels(task.serverId).get(task.model ?? '') ?? task.model;
    const facts = [
        ...checkouts.flatMap(({ branch, repo }) => [
            { icon: SourceCodeSquareIcon, id: `repo:${repo}`, label: 'Repo', value: repo },
            { icon: GitBranchIcon, id: `branch:${repo}`, label: 'Branch', value: branch },
        ]),
        { icon: LaptopIcon, id: 'machine', label: 'Machine', value: machine },
        { icon: Asterisk02Icon, id: 'model', label: 'Model', value: model },
    ].filter((fact) => fact.value);
    if (!facts.length) {
        return null;
    }
    return (
        <CaptainListGroup title="Setup" collapse={collapse}>
            <ListView
                aria-label="Setup"
                className="captain-facts captain-facts--panel"
                variant="secondary"
            >
                {facts.map(({ icon, id, label, value }) => (
                    <ListView.Item key={id} id={id} textValue={label + ' ' + value}>
                        <ListView.ItemContent>
                            <TaskFactLabel icon={icon} label={label} />
                            <ListView.Title className="captain-facts__value">
                                <span
                                    className="block truncate"
                                    data-selectable-text=""
                                    title={value ?? undefined}
                                >
                                    {value}
                                </span>
                            </ListView.Title>
                        </ListView.ItemContent>
                    </ListView.Item>
                ))}
            </ListView>
        </CaptainListGroup>
    );
}
