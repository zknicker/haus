import type { TaskDetail } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import {
    Activity01Icon,
    ArrowRight01Icon,
    Asterisk02Icon,
    ComputerIcon,
    GitBranchIcon,
    SourceCodeSquareIcon,
    UserCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { computerHealthLabel, computerLabel } from '../../computers/presentation.ts';
import { taskActivityLabel } from '../../tasks/task-activity.tsx';
import { useModelLabels } from '../../tasks/use-task-facts.ts';
import { CaptainListGroup } from '../captain-list.tsx';
import { type TaskStartedBy, TaskStartedByValue, useTaskStartedBy } from './task-started-by.tsx';

export function TaskFacts({ server, task }: { server: ServerDetail; task: TaskDetail }) {
    const computers = useComputers(server.id).data;
    const models = useModelLabels(server.id);
    const startedBy = useTaskStartedBy(server.id, task);
    const computer = computers?.find((candidate) => candidate.id === task.computerId);
    const facts = [
        {
            icon: Activity01Icon,
            id: 'status',
            label: 'Status',
            note: null,
            value: task.archivedAt ? 'Archived' : taskActivityLabel(task),
        },
        {
            icon: ComputerIcon,
            id: 'machine',
            label: 'Machine',
            note:
                computer && computer.health !== 'healthy'
                    ? computerHealthLabel(computer.health)
                    : null,
            value: computer ? computerLabel(computer) : computers ? 'No Machine' : null,
        },
        {
            icon: Asterisk02Icon,
            id: 'model',
            label: 'Model',
            note: null,
            value: task.model ? (models.get(task.model) ?? task.model) : 'No model',
        },
        ...(task.repo
            ? [
                  {
                      icon: SourceCodeSquareIcon,
                      id: 'repo',
                      label: 'Repo',
                      note: null,
                      value: task.repo.name,
                  },
                  {
                      icon: GitBranchIcon,
                      id: 'branch',
                      label: 'Base branch',
                      note: null,
                      value: task.repo.ref ?? 'Default branch',
                  },
              ]
            : []),
    ] satisfies TaskFact[];
    return (
        <CaptainListGroup title="Details">
            <TaskFactList startedBy={startedBy}>
                {facts.map((fact) => (
                    <ListView.Item id={fact.id} key={fact.id} textValue={fact.label}>
                        <ListView.ItemContent>
                            <TaskFactLabel icon={fact.icon} label={fact.label} />
                            <ListView.Title className="captain-facts__value">
                                {fact.value ?? ' '}
                                {fact.note ? (
                                    <span className="text-muted"> · {fact.note}</span>
                                ) : null}
                            </ListView.Title>
                        </ListView.ItemContent>
                    </ListView.Item>
                ))}
            </TaskFactList>
        </CaptainListGroup>
    );
}

export function TaskFactList({
    children,
    startedBy,
}: {
    children?: React.ReactNode;
    startedBy: TaskStartedBy | null;
}) {
    return (
        <ListView
            aria-label="Details"
            className="captain-facts captain-facts--panel"
            variant="secondary"
        >
            <ListView.Item
                id="started-by"
                key="started-by"
                onAction={startedBy?.open ?? undefined}
                textValue={startedByText(startedBy)}
            >
                <ListView.ItemContent>
                    <TaskFactLabel icon={UserCircleIcon} label="Started by" />
                    <ListView.Title className="captain-facts__value">
                        {startedBy ? <TaskStartedByValue startedBy={startedBy} /> : ' '}
                    </ListView.Title>
                </ListView.ItemContent>
                {startedBy?.open ? (
                    <ListView.ItemAction>
                        <Icon
                            aria-hidden="true"
                            className="text-muted"
                            icon={ArrowRight01Icon}
                            size={14}
                        />
                    </ListView.ItemAction>
                ) : null}
            </ListView.Item>
            {children}
        </ListView>
    );
}

function startedByText(startedBy: TaskStartedBy | null) {
    if (!startedBy) {
        return 'Started by';
    }
    const place = startedBy.place ? ` · ${startedBy.place}` : '';
    return `Started by ${startedBy.person.name}${place}`;
}

function TaskFactLabel({ icon, label }: { icon: TaskFact['icon']; label: string }) {
    return (
        <>
            <span className="captain-list__glyph">
                <Icon aria-hidden="true" icon={icon} size={14} />
            </span>
            <span className="captain-facts__label">{label}</span>
        </>
    );
}

interface TaskFact {
    icon: React.ComponentProps<typeof Icon>['icon'];
    id: string;
    label: string;
    note: string | null;
    value: string | null;
}
