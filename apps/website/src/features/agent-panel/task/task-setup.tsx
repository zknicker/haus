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
    const checkout = useTaskCheckouts(task)?.[0];
    const machine = useTaskMachineLabel(task);
    const model = useModelLabels(task.serverId).get(task.model ?? '') ?? task.model;
    const facts = [
        { icon: SourceCodeSquareIcon, label: 'Repo', value: checkout?.repo },
        { icon: GitBranchIcon, label: 'Branch', value: checkout?.branch },
        { icon: LaptopIcon, label: 'Machine', value: machine },
        { icon: Asterisk02Icon, label: 'Model', value: model },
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
                {facts.map(({ icon, label, value }) => (
                    <ListView.Item key={label} id={label} textValue={label + ' ' + value}>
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
