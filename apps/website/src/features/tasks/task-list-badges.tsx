import { modelProviderFor, modelProviderNames, type TaskActor } from '@haus/api';
import { Button, Chip, Tooltip } from '@heroui/react';
import { LaptopIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { useChatAppearances } from '../../hooks/servers/use-chats.ts';
import { useHumanDirectory } from '../../hooks/servers/use-human-directory.ts';
import { useOpenIssue } from '../issues/use-open-issue.ts';
import { ModelAccountLogo } from '../settings/models/connections/model-account-mark.tsx';
import type { taskListCode } from './tasks-page-model.ts';

export interface TaskStarter {
    avatarUrl: null | string;
    label: string;
}

export function useTaskStarters(serverId: string) {
    const agents = useAgentAppearances(serverId);
    const humans = useHumanDirectory(serverId);
    return React.useCallback(
        (actor: TaskActor) => {
            if (actor.kind === 'user') {
                const starter: TaskStarter = {
                    avatarUrl: humans.avatarUrl(actor.userId),
                    label: humans.name(actor.userId),
                };
                return starter;
            }
            const agent = agents.find((candidate) => candidate.id === actor.agentId);
            const starter: TaskStarter = {
                avatarUrl: agent?.avatarUrl ?? null,
                label: agent?.displayName ?? 'Captain',
            };
            return starter;
        },
        [agents, humans]
    );
}

export function LinkedIssue({ code }: { code: NonNullable<ReturnType<typeof taskListCode>> }) {
    const openIssue = useOpenIssue();
    return (
        <span className="flex items-center">
            <Button size="sm" variant="ghost" onPress={() => openIssue({ code: code.label })}>
                Issue {code.label}
            </Button>
            {code.more.length ? (
                <Tooltip delay={0}>
                    <Tooltip.Trigger aria-label={`Other linked Issues: ${code.more.join(', ')}`}>
                        +{code.more.length}
                    </Tooltip.Trigger>
                    <Tooltip.Content>{code.more.join(', ')}</Tooltip.Content>
                </Tooltip>
            ) : null}
        </span>
    );
}

export function TaskStarterMark({ starter }: { starter: TaskStarter }) {
    return (
        <span
            aria-label={`Started by ${starter.label}`}
            className="flex shrink-0"
            role="img"
            title={`Started by ${starter.label}`}
        >
            <EntityAvatar name={starter.label} size={32} src={starter.avatarUrl} />
        </span>
    );
}

export function TaskProjectBadge({ projectId, serverId }: { projectId: string; serverId: string }) {
    const chat = useChatAppearances(serverId).get(projectId);
    if (!chat?.name) {
        return null;
    }
    return (
        <Chip className="task-badge" size="sm" variant="soft">
            <ChannelIconBox color={chat.color ?? null} icon={chat.icon ?? null} size="badge" />
            <Chip.Label className="max-w-40 truncate">{chat.name}</Chip.Label>
        </Chip>
    );
}

export function TaskModelBadge({ label, model }: { label: null | string; model: string }) {
    const provider = modelProviderFor(model);
    return (
        <Chip className="task-badge" size="sm" variant="soft">
            <span className="chip-mark">
                <ModelAccountLogo account={provider} />
            </span>
            <Chip.Label className="max-w-40 truncate">
                {label ?? modelProviderNames[provider]}
            </Chip.Label>
        </Chip>
    );
}

export function TaskMachineBadge({ label }: { label: string }) {
    return (
        <Chip className="task-badge task-badge--quiet" size="sm" variant="tertiary">
            <span className="chip-mark">
                <Icon aria-hidden="true" icon={LaptopIcon} size={14} />
            </span>
            <Chip.Label className="max-w-32 truncate">{label}</Chip.Label>
        </Chip>
    );
}
