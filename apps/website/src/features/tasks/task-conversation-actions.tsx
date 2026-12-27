import type { TaskDetail } from '@haus/api';
import { Dropdown, Label, Separator } from '@heroui/react';
import {
    GitPullRequestIcon,
    Globe02Icon,
    Notification01Icon,
    NotificationOff01Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { useSetTaskFollow } from '../../hooks/tasks/use-set-task-follow.ts';
import { useTaskPanel } from '../agent-panel/task/use-task-panel.ts';
import { pullLabel, pullMark } from './task-progress.ts';
import { pullRequestStateChip } from './work/task-work-model.ts';

const markTones = {
    attention: 'text-(--task-failed)',
    pull: 'text-muted',
    ready: 'text-success',
} as const;

export function TaskConversationActions({ task }: { task: TaskDetail }) {
    const panel = useTaskPanel(task);
    const setFollowed = useSetTaskFollow(task);
    const followLabel = task.followed ? 'Stop following task' : 'Follow task';
    return (
        <>
            <Dropdown.Section>
                <Dropdown.Item
                    id="follow"
                    onAction={() => setFollowed(!task.followed)}
                    textValue={followLabel}
                >
                    <Icon
                        icon={task.followed ? NotificationOff01Icon : Notification01Icon}
                        size={16}
                    />
                    <Label>{followLabel}</Label>
                </Dropdown.Item>
                {panel.runningPorts.map((port) => (
                    <Dropdown.Item
                        id={String(port)}
                        key={port}
                        onAction={() => panel.show({ port, tab: 'app' })}
                        textValue={`Open localhost:${port}`}
                    >
                        <Icon icon={Globe02Icon} size={16} />
                        <Label>Open localhost:{port}</Label>
                    </Dropdown.Item>
                ))}
                {task.pullRequests.map((pull) => {
                    const status =
                        pull.state === 'open' || pull.state === 'draft'
                            ? pullLabel(pull)
                            : pullRequestStateChip[pull.state].label;
                    const label = `Pull request #${pull.number} · ${status}`;
                    return (
                        <Dropdown.Item
                            id={pull.url}
                            key={pull.url}
                            onAction={() => panel.show({ tab: 'pull-request', url: pull.url })}
                            textValue={label}
                        >
                            <Icon
                                className={markTones[pullMark(pull)]}
                                icon={GitPullRequestIcon}
                                size={16}
                            />
                            <Label>{label}</Label>
                        </Dropdown.Item>
                    );
                })}
            </Dropdown.Section>
            <Separator />
        </>
    );
}
