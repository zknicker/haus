import { channelDescriptionMaxLength, type Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Input, Separator, TextField } from '@heroui/react';
import { useProjectUpdate } from '../../../hooks/projects/use-project-update.ts';
import { useSavedField } from '../../../hooks/use-saved-field.ts';
import { dashSpaces, projectNameIssue } from '../../chats/channel-handle.ts';
import { normalizeProjectKey, projectKeyIssue } from '../../chats/project-key.ts';
import { SettingsFact, SettingsRowError } from '../layout/settings-text.tsx';
import { ProjectMachineRow } from './project-machine-row.tsx';

export function ProjectGeneralSection({ project }: { project: Project }) {
    const isDisabled = Boolean(project.archivedAt);
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>General</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                <ProjectNameRow isDisabled={isDisabled} project={project} />
                <Separator />
                <ProjectDescriptionRow isDisabled={isDisabled} project={project} />
                <Separator />
                <ProjectKeyRow isDisabled={isDisabled} project={project} />
                <Separator />
                <ProjectMachineRow isDisabled={isDisabled} project={project} />
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function ProjectNameRow({ isDisabled, project }: { isDisabled: boolean; project: Project }) {
    const { update } = useProjectUpdate(project);
    const name = useSavedField({
        draftKey: `project:${project.id}:name`,
        invalid: projectNameIssue,
        save: (next) => update({ name: next }),
        saved: project.name,
    });

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Name</ItemCard.Title>
                <ItemCard.Description>Shown on its Tasks and Issues.</ItemCard.Description>
                <SettingsRowError>{name.error}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                <TextField
                    {...name.field}
                    aria-label="Project name"
                    className="settings-control--wide"
                    isDisabled={isDisabled}
                    onChange={(value) => name.field.onChange(dashSpaces(value))}
                >
                    <Input {...name.input} placeholder="planning" />
                </TextField>
            </ItemCard.Action>
        </ItemCard>
    );
}

function ProjectDescriptionRow({ isDisabled, project }: { isDisabled: boolean; project: Project }) {
    const { update } = useProjectUpdate(project);
    const description = useSavedField({
        draftKey: `project:${project.id}:description`,
        mayBeEmpty: true,
        save: (next) => update({ description: next || null }),
        saved: project.description ?? '',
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

function ProjectKeyRow({ isDisabled, project }: { isDisabled: boolean; project: Project }) {
    const { update } = useProjectUpdate(project);
    const key = useSavedField({
        draftKey: `project:${project.id}:key`,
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
