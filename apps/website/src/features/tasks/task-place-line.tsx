import type { TaskDetail } from '@haus/api';
import { pullRequestNumber } from '@haus/api';
import { Button, Tooltip } from '@heroui/react';
import {
    Asterisk02Icon,
    GitBranchIcon,
    GitPullRequestIcon,
    Globe02Icon,
    LaptopIcon,
    SourceCodeSquareIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup, TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { useTaskCheckouts } from '../../hooks/tasks/use-task-checkouts.ts';
import { useTaskPanel } from '../agent-panel/task/use-task-panel.ts';
import { pullMark } from './task-progress.ts';
import { useModelLabels, useTaskMachineLabel } from './use-task-facts.ts';
import { pullRequestStateChip } from './work/task-work-model.ts';

const markTones = {
    attention: 'text-(--task-failed)',
    pull: 'text-muted',
    ready: 'text-success',
} as const;

export function TaskPlaceLine({ task }: { task: TaskDetail }) {
    const checkout = useTaskCheckouts(task)?.[0];
    const machine = useTaskMachineLabel(task);
    const model = useModelLabels(task.serverId).get(task.model ?? '') ?? task.model;
    const panel = useTaskPanel(task);
    return (
        <div className="task-place-line" data-testid="task-place-line">
            <dl className="task-place-line__facts">
                {checkout ? (
                    <PlaceFact icon={SourceCodeSquareIcon} label="Repo" value={checkout.repo} />
                ) : null}
                {checkout?.branch ? (
                    <PlaceFact icon={GitBranchIcon} label="Branch" value={checkout.branch} />
                ) : null}
                {machine ? <PlaceFact icon={LaptopIcon} label="Machine" value={machine} /> : null}
                {model ? <PlaceFact icon={Asterisk02Icon} label="Model" value={model} /> : null}
            </dl>
            {panel.open ? null : (
                <TooltipGroup placement="bottom">
                    <div className="task-place-line__work">
                        {panel.runningPorts.map((port) => (
                            <WorkButton
                                icon={<Icon aria-hidden="true" icon={Globe02Icon} size={14} />}
                                key={port}
                                label={`localhost:${port}`}
                                name={`Open localhost:${port}`}
                                onShow={() => panel.show({ port, tab: 'app' })}
                            />
                        ))}
                        {task.pullRequests.map((pull) => {
                            const { state, url } = pull;
                            return (
                                <WorkButton
                                    icon={
                                        <Icon
                                            aria-hidden="true"
                                            className={markTones[pullMark(pull)]}
                                            icon={GitPullRequestIcon}
                                            size={14}
                                        />
                                    }
                                    key={url}
                                    label={`#${pullRequestNumber(url)}`}
                                    name={`Open pull request #${pullRequestNumber(url)} · ${pullRequestStateChip[state].label}`}
                                    onShow={() => panel.show({ tab: 'pull-request', url })}
                                />
                            );
                        })}
                    </div>
                </TooltipGroup>
            )}
        </div>
    );
}

function PlaceFact({
    icon,
    label,
    value,
}: {
    icon: React.ComponentProps<typeof Icon>['icon'];
    label: string;
    value: string;
}) {
    return (
        <div className="task-place-line__fact" title={value}>
            <dt>
                <Icon aria-label={label} icon={icon} size={14} />
            </dt>
            <dd data-selectable-text="">{value}</dd>
        </div>
    );
}

function WorkButton({
    icon,
    label,
    name,
    onShow,
}: {
    icon: React.ReactNode;
    label: string;
    name: string;
    onShow: () => void;
}) {
    return (
        <Tooltip>
            <Button
                aria-label={name}
                className="task-place-line__button"
                onPress={onShow}
                size="sm"
                variant="ghost"
            >
                {icon}
                {label}
            </Button>
            <TooltipGroupContent>{name}</TooltipGroupContent>
        </Tooltip>
    );
}
