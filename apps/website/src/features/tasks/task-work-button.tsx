import type { TaskDetail } from '@haus/api';
import { pullRequestNumber } from '@haus/api';
import { Button, Dropdown, Label, Tooltip } from '@heroui/react';
import {
    ArrowDown01Icon,
    GitPullRequestIcon,
    Globe02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { useTaskPanel } from '../agent-panel/task/use-task-panel.ts';
import { pullMark } from './task-progress.ts';
import { pullRequestStateChip } from './work/task-work-model.ts';

const markTones = {
    attention: 'text-(--task-failed)',
    pull: 'text-muted',
    ready: 'text-success',
} as const;

export function TaskWorkButton({ task }: { task: TaskDetail }) {
    const panel = useTaskPanel(task);
    if (panel.open) {
        return null;
    }
    const links = [
        ...panel.runningPorts.map((port) => ({
            icon: <Icon aria-hidden="true" icon={Globe02Icon} size={16} />,
            id: String(port),
            label: `localhost:${port}`,
            name: `Open localhost:${port}`,
            open: () => panel.show({ port, tab: 'app' }),
        })),
        ...task.pullRequests.map((pull) => {
            const label = `#${pullRequestNumber(pull.url)}`;
            return {
                icon: (
                    <Icon
                        aria-hidden="true"
                        className={markTones[pullMark(pull)]}
                        icon={GitPullRequestIcon}
                        size={16}
                    />
                ),
                id: pull.url,
                label,
                name: `Open pull request ${label} · ${pullRequestStateChip[pull.state].label}`,
                open: () => panel.show({ tab: 'pull-request', url: pull.url }),
            };
        }),
    ];
    const [first] = links;
    if (!first) {
        return null;
    }
    if (links.length === 1) {
        return (
            <Tooltip>
                <Button aria-label={first.name} onPress={first.open} size="sm" variant="ghost">
                    {first.icon}
                    <span className="@max-[25rem]/band:hidden">{first.label}</span>
                </Button>
                <TooltipGroupContent>{first.name}</TooltipGroupContent>
            </Tooltip>
        );
    }
    return (
        <Dropdown>
            <Button aria-label="Apps and pull requests" size="sm" variant="ghost">
                {first.icon}
                {links.length}
                <Icon aria-hidden="true" icon={ArrowDown01Icon} size={14} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label="Apps and pull requests">
                    {links.map((link) => (
                        <Dropdown.Item
                            id={link.id}
                            key={link.id}
                            onAction={link.open}
                            textValue={link.name}
                        >
                            {link.icon}
                            <Label>{link.name}</Label>
                        </Dropdown.Item>
                    ))}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
