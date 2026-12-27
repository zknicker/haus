import type { TaskDetail } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import {
    Activity01Icon,
    ArrowRight01Icon,
    UserCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { taskActivityLabel } from '../../tasks/task-activity.tsx';
import { CaptainListGroup } from '../captain-list.tsx';
import { type TaskStartedBy, TaskStartedByValue, useTaskStartedBy } from './task-started-by.tsx';

export function TaskFacts({ server, task }: { server: ServerDetail; task: TaskDetail }) {
    const startedBy = useTaskStartedBy(server.id, task);
    return (
        <CaptainListGroup title="Details">
            <TaskFactList startedBy={startedBy}>
                <ListView.Item id="status" key="status" textValue="Status">
                    <ListView.ItemContent>
                        <TaskFactLabel icon={Activity01Icon} label="Status" />
                        <ListView.Title className="captain-facts__value">
                            {task.archivedAt ? 'Archived' : taskActivityLabel(task)}
                        </ListView.Title>
                    </ListView.ItemContent>
                </ListView.Item>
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
    const label = startedBy?.place ? 'From' : 'Started by';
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
                textValue={startedByText(label, startedBy)}
            >
                <ListView.ItemContent>
                    <TaskFactLabel icon={UserCircleIcon} label={label} />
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

function startedByText(label: string, startedBy: TaskStartedBy | null) {
    if (!startedBy) {
        return label;
    }
    const place = startedBy.place ? ` · ${startedBy.place}` : '';
    return `${label} ${startedBy.person.name}${place}`;
}

export function TaskFactLabel({
    icon,
    label,
}: {
    icon: React.ComponentProps<typeof Icon>['icon'];
    label: string;
}) {
    return (
        <>
            <span className="captain-list__glyph">
                <Icon aria-hidden="true" icon={icon} size={14} />
            </span>
            <span className="captain-facts__label">{label}</span>
        </>
    );
}
