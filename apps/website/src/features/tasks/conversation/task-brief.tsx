import type { Task, TaskOrigin } from '@haus/api';
import { Button, Disclosure, Link } from '@heroui/react';
import { ArrowLeft01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useTaskParent } from '../../../hooks/tasks/use-task-parent.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { briefPreview } from './task-brief-text.ts';
import { TaskOrchestration } from './task-orchestration.tsx';

export function TaskBrief({
    children,
    content,
    parentTask,
    origin,
    taskId,
}: {
    children: React.ReactNode;
    content: string;
    origin: TaskOrigin | null;
    parentTask: Task['parentTask'];
    taskId: string;
}) {
    const [expanded, setExpanded] = React.useState(false);
    const preview = briefPreview(content);
    const { server } = useServerContext();
    const parent = useTaskParent(server.id, { origin, parentTask });
    const heading = parent ? (
        <div className="flex min-w-0 items-center gap-1.5 text-sm">
            <Link aria-label={`Back to parent task, ${parent.label}`} onPress={parent.onPress}>
                <Icon aria-hidden icon={ArrowLeft01Icon} size={14} />
                <span>Back to parent task</span>
            </Link>
        </div>
    ) : (
        <TaskOrchestration origin={origin} taskId={taskId} />
    );

    if (preview === null) {
        return (
            <div className="flex min-w-0 flex-col gap-1">
                {heading}
                {children}
            </div>
        );
    }

    return (
        <Disclosure
            aria-label={parentTask ? 'Child Task assignment' : 'Crew assignment'}
            className="task-brief"
            isExpanded={expanded}
            onExpandedChange={setExpanded}
        >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3">
                {heading}
                <Disclosure.Heading>
                    <Button size="sm" slot="trigger" variant="ghost">
                        {expanded ? 'Hide brief' : 'Full brief'}
                        <Disclosure.Indicator />
                    </Button>
                </Disclosure.Heading>
            </div>
            {expanded ? null : (
                <p
                    className="line-clamp-3 text-base [overflow-wrap:anywhere]"
                    data-selectable-text=""
                >
                    {preview}
                </p>
            )}
            <Disclosure.Content>{expanded ? children : null}</Disclosure.Content>
        </Disclosure>
    );
}
