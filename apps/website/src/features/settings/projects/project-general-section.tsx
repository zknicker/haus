import { type Chat, channelDescriptionMaxLength, type Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Input, Separator, TextField } from '@heroui/react';
import { useChannelUpdate } from '../../../hooks/servers/use-channel-update.ts';
import { useSavedField } from '../../../hooks/use-saved-field.ts';
import { channelHandleIssue } from '../../chats/channel-handle.ts';
import { normalizeProjectKey, projectKeyIssue } from '../../chats/project-key.ts';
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
    const { update } = useChannelUpdate(chat);
    const name = useSavedField({
        draftKey: `chat:${chat.id}:name`,
        invalid: channelHandleIssue,
        save: (next) => update({ name: next }),
        saved: chat.name ?? '',
    });

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Name</ItemCard.Title>
                <ItemCard.Description>The project channel’s name.</ItemCard.Description>
                <SettingsRowError>{name.error}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    {...name.field}
                    aria-label="Project name"
                    className="settings-control--wide"
                    isDisabled={isDisabled}
                >
                    <Input {...name.input} placeholder="planning" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

function ProjectDescriptionRow({ chat, isDisabled }: { chat: Chat; isDisabled: boolean }) {
    const { update } = useChannelUpdate(chat);
    const description = useSavedField({
        draftKey: `chat:${chat.id}:description`,
        mayBeEmpty: true,
        save: (next) => update({ description: next || null }),
        saved: chat.description ?? '',
    });

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Description</ItemCard.Title>
                <ItemCard.Description>Tells Captains what belongs here.</ItemCard.Description>
                <SettingsRowError>{description.error}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    {...description.field}
                    aria-label="Project description"
                    className="settings-control--wide"
                    isDisabled={isDisabled}
                    maxLength={channelDescriptionMaxLength}
                >
                    <Input {...description.input} placeholder="What this project is for" />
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
    const { update } = useChannelUpdate(chat);
    const key = useSavedField({
        draftKey: `chat:${chat.id}:key`,
        invalid: projectKeyIssue,
        normalize: normalizeProjectKey,
        save: (next) => update({ key: next }),
        saved: project.key,
    });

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
                <SettingsRowError>{key.error}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    {...key.field}
                    aria-label="Issue key"
                    className="w-24"
                    isDisabled={isDisabled}
                >
                    <Input {...key.input} placeholder="OPS" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

const issueKeyDescription = 'Prefixes issue numbers. Fixed once used.';
