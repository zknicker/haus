import type { Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Separator } from '@heroui/react';
import { ArchiveRestoreIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ChannelIconBox } from '../../../components/chats/channel-icon-box.tsx';
import { IconAction } from '../../../components/ui/icon-action.tsx';
import { useArchivedChats } from '../../../hooks/servers/use-archived-chats.ts';
import { useChannelArchived } from '../../../hooks/servers/use-channel-lifecycle.ts';
import { SettingsRowError } from '../layout/settings-text.tsx';

export function ArchivedProjectsSection({
    canRestore,
    projects,
    serverId,
}: {
    canRestore: boolean;
    projects: readonly Project[];
    serverId: string;
}) {
    const chats = useArchivedChats(serverId).data;
    const { setArchived } = useChannelArchived();
    const [failures, setFailures] = React.useState<Record<string, string | undefined>>({});
    if (projects.length === 0) {
        return null;
    }

    const restore = async (chatId: string) => {
        const show = (message: string | undefined) =>
            setFailures((current) => ({ ...current, [chatId]: message }));
        show(undefined);
        const outcome = await setArchived({ id: chatId, serverId }, false);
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
                {projects.map((project, index) => {
                    const chat = chats?.find((candidate) => candidate.id === project.chatId);
                    return (
                        <React.Fragment key={project.chatId}>
                            {index > 0 ? <Separator /> : null}
                            <ItemCard>
                                <ChannelIconBox
                                    color={chat?.color ?? null}
                                    icon={chat?.icon ?? null}
                                    size="topbar"
                                />
                                <ItemCard.Content>
                                    <ItemCard.Title>#{project.name}</ItemCard.Title>
                                    <ItemCard.Description>
                                        Archived {formatArchivedAt(chat?.archivedAt ?? null)}
                                    </ItemCard.Description>
                                    <SettingsRowError>{failures[project.chatId]}</SettingsRowError>
                                </ItemCard.Content>
                                {canRestore ? (
                                    <ItemCard.Action>
                                        <IconAction
                                            icon={ArchiveRestoreIcon}
                                            label="Restore"
                                            onPress={() => void restore(project.chatId)}
                                            spokenLabel={`Restore #${project.name}`}
                                        />
                                    </ItemCard.Action>
                                ) : null}
                            </ItemCard>
                        </React.Fragment>
                    );
                })}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function formatArchivedAt(value: string | null) {
    return value
        ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
        : 'recently';
}
