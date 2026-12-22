import { type Chat, channelDescriptionMaxLength, type Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Input, Separator, TextField } from '@heroui/react';
import type * as React from 'react';
import { useChannelUpdate } from '../../../hooks/servers/use-channel-update.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { channelHandleIssue } from '../../chats/channel-handle.ts';
import {
    normalizeProjectKey,
    projectKeyIssue,
    projectKeyRefusal,
} from '../../chats/project-key.ts';
import { SettingsFact, SettingsRowError } from '../layout/settings-text.tsx';
import { ProjectMachineRow } from './project-machine-row.tsx';

export function ProjectGeneralSection({ chat, project }: { chat: Chat; project: Project }) {
    const isDisabled = Boolean(chat.archivedAt);
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>General</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                <ProjectNameRow chat={chat} isDisabled={isDisabled} />
                <Separator />
                <ProjectDescriptionRow chat={chat} isDisabled={isDisabled} />
                <Separator />
                <ProjectKeyRow chat={chat} isDisabled={isDisabled} project={project} />
                <Separator />
                <ProjectMachineRow isDisabled={isDisabled} project={project} />
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function ProjectNameRow({ chat, isDisabled }: { chat: Chat; isDisabled: boolean }) {
    const update = useChannelUpdate(chat);
    const current = chat.name ?? '';
    const name = useFieldDraft(current);
    const issue = channelHandleIssue(name.value);
    const save = () => {
        const next = name.value.trim();
        if (!next || next === current) {
            name.revert();
            return;
        }
        if (issue || update.error) {
            return;
        }
        void name.commit(() => update.update({ name: next }));
    };

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Name</ItemCard.Title>
                <ItemCard.Description>The project channel’s name.</ItemCard.Description>
                <SettingsRowError>{issue ?? update.error?.message}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    aria-label="Project name"
                    className="settings-control--wide"
                    isDisabled={isDisabled}
                    isInvalid={Boolean(issue ?? update.error)}
                    onBlur={save}
                    onChange={(value) => {
                        update.reset();
                        name.change(value);
                    }}
                    onKeyDown={blurOnEnter}
                    value={name.value}
                >
                    <Input placeholder="planning" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

function ProjectDescriptionRow({ chat, isDisabled }: { chat: Chat; isDisabled: boolean }) {
    const update = useChannelUpdate(chat);
    const current = chat.description ?? '';
    const description = useFieldDraft(current);
    const save = () => {
        const next = description.value.trim();
        if (next === current) {
            description.revert();
            return;
        }
        if (update.error) {
            return;
        }
        void description.commit(() => update.update({ description: next || null }));
    };

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Description</ItemCard.Title>
                <ItemCard.Description>Tells Captains what belongs here.</ItemCard.Description>
                <SettingsRowError>{update.error?.message}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    aria-label="Project description"
                    className="settings-control--wide"
                    isDisabled={isDisabled}
                    isInvalid={Boolean(update.error)}
                    maxLength={channelDescriptionMaxLength}
                    onBlur={save}
                    onChange={(value) => {
                        update.reset();
                        description.change(value);
                    }}
                    onKeyDown={blurOnEnter}
                    value={description.value}
                >
                    <Input placeholder="What this project is for" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

function ProjectKeyRow({
    chat,
    isDisabled,
    project,
}: {
    chat: Chat;
    isDisabled: boolean;
    project: Project;
}) {
    const update = useChannelUpdate(chat);
    const key = useFieldDraft(project.key);
    const issue = projectKeyIssue(key.value) ?? projectKeyRefusal(update.error);
    const save = () => {
        if (!key.value || key.value === project.key) {
            key.revert();
            return;
        }
        if (issue || update.error) {
            return;
        }
        void key.commit(() => update.update({ key: key.value }));
    };

    if (!project.keyEditable) {
        return (
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Issue key</ItemCard.Title>
                    <ItemCard.Description>{issueKeyDescription}</ItemCard.Description>
                </ItemCard.Content>
                <ItemCard.Action>
                    <SettingsFact>{project.key}</SettingsFact>
                </ItemCard.Action>
            </ItemCard>
        );
    }
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Issue key</ItemCard.Title>
                <ItemCard.Description>{issueKeyDescription}</ItemCard.Description>
                <SettingsRowError>{issue ?? update.error?.message}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    aria-label="Issue key"
                    className="w-24"
                    isDisabled={isDisabled}
                    isInvalid={Boolean(issue)}
                    onBlur={save}
                    onChange={(value) => {
                        update.reset();
                        key.change(normalizeProjectKey(value));
                    }}
                    onKeyDown={blurOnEnter}
                    value={key.value}
                >
                    <Input placeholder="OPS" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

const issueKeyDescription = 'Prefixes issue numbers. Fixed once used.';

function blurOnEnter(event: React.KeyboardEvent) {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        event.target.blur();
    }
}
