import type { Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { ArchiveRestoreIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ChannelIconBox } from '../../../components/chats/channel-icon-box.tsx';
import { IconAction } from '../../../components/ui/icon-action.tsx';
import { useProjectArchived } from '../../../hooks/projects/use-project-lifecycle.ts';
import { SettingsRowError } from '../layout/settings-text.tsx';

export function ArchivedProjectsSection({
    canRestore,
    projects,
}: {
    canRestore: boolean;
    projects: readonly Project[];
}) {
    const setArchived = useProjectArchived();
    const [failures, setFailures] = React.useState<Record<string, string | undefined>>({});
    if (projects.length === 0) {
        return null;
    }

    const restore = async (project: Project) => {
        const show = (message: string | undefined) =>
            setFailures((current) => ({ ...current, [project.id]: message }));
        show(undefined);
        const outcome = await setArchived(project, false);
        if (!outcome.saved) {
            show(outcome.error?.message);
        }
    };

    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>
                    Archived
                    <span className="text-muted ms-2 tabular-nums">{projects.length}</span>
                </ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                {projects.map((project, index) => (
                    <React.Fragment key={project.id}>
                        {index > 0 ? <Separator /> : null}
                        <ItemCard>
                            <ChannelIconBox
                                color={project.color}
                                icon={project.icon}
                                size="topbar"
                            />
                            <ItemCard.Content>
                                <ItemCard.Title>{project.name}</ItemCard.Title>
                                <ItemCard.Description>
                                    Archived {formatArchivedAt(project.archivedAt)}
                                </ItemCard.Description>
                                <SettingsRowError>{failures[project.id]}</SettingsRowError>
                            </ItemCard.Content>
                            {canRestore ? (
                                <ItemCard.Action>
                                    <IconAction
                                        icon={ArchiveRestoreIcon}
                                        label="Restore"
                                        onPress={() => void restore(project)}
                                        spokenLabel={`Restore ${project.name}`}
                                    />
                                </ItemCard.Action>
                            ) : null}
                        </ItemCard>
                    </React.Fragment>
                ))}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function formatArchivedAt(value: string | null) {
    return value
        ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
        : null;
}
