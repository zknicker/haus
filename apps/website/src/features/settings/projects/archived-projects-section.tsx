import type { Project } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import * as React from 'react';
import { ChannelIconBox } from '../../../components/chats/channel-icon-box.tsx';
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
    const { error, setArchived } = useChannelArchived();
    const [restored, setRestored] = React.useState<string>();
    if (projects.length === 0) {
        return null;
    }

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
                                    {restored === project.chatId ? (
                                        <SettingsRowError>{error?.message}</SettingsRowError>
                                    ) : null}
                                </ItemCard.Content>
                                {canRestore ? (
                                    <ItemCard.Action>
                                        <Button
                                            onPress={() => {
                                                setRestored(project.chatId);
                                                void setArchived(
                                                    { id: project.chatId, serverId },
                                                    false
                                                );
                                            }}
                                            size="sm"
                                            variant="secondary"
                                        >
                                            Restore
                                        </Button>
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
