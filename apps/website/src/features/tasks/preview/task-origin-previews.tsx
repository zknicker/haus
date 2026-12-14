import type { TaskPreview } from '@haus/api';
import { Tooltip } from '@heroui/react';
import { ArrowRight01Icon, GitForkIcon } from '@hugeicons-pro/core-stroke-rounded';
import {
    entityHoverDelay,
    hausHoverCardClassName,
} from '../../../components/ui/cursor-hover-card.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { opensPlace } from '../../../hooks/desktop-tabs/tab-open-gesture.ts';
import { useActiveTask } from '../../../hooks/tasks/use-active-task.ts';
import { useOpenTaskReference } from '../../../hooks/tasks/use-open-task-reference.ts';
import { cn } from '../../../lib/utils.ts';
import { underBubbleColumnClassName } from '../../chats/message/under-bubble.ts';
import { TaskActivityDisc } from '../task-activity-glyph.tsx';
import { taskActivityLabel } from '../task-activity.tsx';
import { TaskStateDisc } from '../task-state-disc.tsx';
import { taskStateLabels, taskStateOf } from '../task-state.ts';
import { TaskBranchPreview } from './task-branch-preview.tsx';

export function TaskOriginPreviews({
    previews,
    serverId,
}: {
    previews: readonly TaskPreview[];
    serverId: string;
}) {
    if (!previews.length) {
        return null;
    }
    const subtasks = previews.every((preview) => preview.parentTaskId);
    const label =
        previews.length === 1 ? 'Started 1 subtask' : `Started ${previews.length} subtasks`;
    return (
        <div
            role="group"
            aria-label={subtasks ? label : 'Tasks'}
            className={
                subtasks
                    ? 'mt-4 w-full max-w-md min-w-0 self-start ps-1.5'
                    : underBubbleColumnClassName
            }
            data-slot="task-origin-previews"
        >
            {subtasks ? (
                <div className="text-muted flex items-center gap-1.5 pb-1 text-sm">
                    <Icon aria-hidden icon={GitForkIcon} size={15} />
                    {label}
                </div>
            ) : null}
            {previews.map((preview) => (
                <div
                    className={cn('task-branch min-w-0', !subtasks && 'w-fit max-w-full')}
                    key={preview.taskId}
                >
                    <TaskBranch preview={preview} serverId={serverId} />
                </div>
            ))}
        </div>
    );
}

function TaskBranch({ preview, serverId }: { preview: TaskPreview; serverId: string }) {
    const openTask = useOpenTaskReference(serverId);
    const active = useActiveTask(serverId, preview.taskId);
    const state = taskStateOf(preview);
    const activity = state === 'active' ? active : undefined;
    const status = activity ? taskActivityLabel(activity) : taskStateLabels[state];
    const title = activity?.title ?? preview.title;
    const unread = preview.unreadCount > 0 && preview.messageCount > 1;
    const mark = activity ? (
        <TaskActivityDisc activity={activity.activity} />
    ) : (
        <TaskStateDisc state={state} />
    );
    return (
        <Tooltip delay={entityHoverDelay.open} closeDelay={0}>
            <Tooltip.Trigger<'button'>
                render={(props) => <button type="button" {...props} />}
                onClick={() => void openTask({ shortId: preview.shortId, taskId: preview.taskId })}
                {...opensPlace}
                aria-label={[
                    `Open task ${title}`,
                    status,
                    unread ? `${preview.unreadCount} new` : null,
                ]
                    .filter(Boolean)
                    .join(', ')}
                className={cn(
                    'hover:bg-default-hover flex w-full min-w-0 cursor-[var(--cursor-interactive)] items-center rounded-xl px-2 py-1.5 text-left font-medium',
                    preview.parentTaskId ? 'gap-2.5 text-base' : 'gap-2 text-sm'
                )}
            >
                {mark}
                <span className="min-w-0 flex-1 truncate">{title}</span>
                {unread ? (
                    <span aria-hidden className="bg-accent size-1.5 shrink-0 rounded-full" />
                ) : null}
                {preview.parentTaskId ? (
                    <span className="text-muted shrink-0 text-sm font-normal">{status}</span>
                ) : null}
                <Icon
                    aria-hidden
                    className="text-muted size-3.5 shrink-0"
                    icon={ArrowRight01Icon}
                />
            </Tooltip.Trigger>
            <Tooltip.Content
                placement="top start"
                offset={8}
                className={cn(
                    'tooltip--card hover-card__content w-80 max-w-[calc(100vw-1.5rem)]',
                    hausHoverCardClassName
                )}
            >
                <TaskBranchPreview
                    mark={mark}
                    model={activity?.model ?? preview.model}
                    preview={preview}
                    serverId={serverId}
                    status={status}
                    title={title}
                />
            </Tooltip.Content>
        </Tooltip>
    );
}
