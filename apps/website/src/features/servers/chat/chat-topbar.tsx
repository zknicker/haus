import type { Chat } from '@haus/api';
import { Button, Chip, Tooltip } from '@heroui/react';
import { SidebarRightIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { ChannelIconBox } from '../../../components/chats/channel-icon-box.tsx';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { useAgentMark } from '../../../hooks/members/use-agents.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { CaptainPanelToggle } from '../../agent-panel/agent-panel-toggle.tsx';
import { CaptainNewTaskButton } from '../../capy-shell/captain-new-task-button.tsx';
import { openCaptainProfile } from '../../members/agent-profile/captain-profile-store.ts';
import { SectionHeader, shellBandIconSize } from '../../shell/section-header.tsx';
import { ChannelActions } from './channel-actions.tsx';
import { DmActions } from './dm-actions.tsx';

export function ChatTopbar({
    artifactVisible,
    chat,
    chatName,
    onOpenFiles,
    onToggleArtifacts,
    panelKey,
    server,
}: {
    artifactVisible: boolean;
    chat: Chat;
    chatName: string;
    onOpenFiles: () => void;
    onToggleArtifacts: () => void;
    panelKey: string | null;
    server: ServerDetail;
}) {
    const captainId = chat.kind === 'captain' ? chat.peerAgentId : null;
    const peerAgent = useAgentMark(chat.serverId, captainId ?? '') ?? null;

    const actions =
        chat.kind === 'channel' ? (
            <ChannelActions
                chat={chat}
                chatName={chatName}
                onOpenFiles={onOpenFiles}
                server={server}
            />
        ) : (
            <DmActions
                chatName={chatName}
                content={{ chatId: chat.id, onOpenFiles }}
                peerAgent={peerAgent}
            />
        );
    return (
        <SectionHeader
            leading={
                peerAgent ? (
                    <h1 aria-label={peerAgent.displayName} className="flex min-w-0">
                        <Button
                            aria-label={`Open ${peerAgent.displayName}’s profile`}
                            className="max-w-full"
                            size="sm"
                            variant="ghost"
                            onPress={() => openCaptainProfile(peerAgent.id)}
                        >
                            <EntityAvatar
                                name={peerAgent.displayName}
                                size={24}
                                src={peerAgent.avatarUrl}
                            />
                            <span className="truncate font-semibold">{peerAgent.displayName}</span>
                            <span className="text-muted truncate font-normal">
                                @{peerAgent.handle}
                            </span>
                        </Button>
                    </h1>
                ) : (
                    <ChatTopbarIdentity
                        mark={
                            chat.kind === 'channel' ? (
                                <ChannelIconBox size="topbar" />
                            ) : (
                                <EntityAvatar name={chatName} size={24} src={null} />
                            )
                        }
                        name={chatName}
                    />
                )
            }
            meta={<ChatTopbarMeta chat={chat} />}
        >
            {peerAgent ? (
                <CaptainNewTaskButton captainId={peerAgent.id} slug={server.slug} />
            ) : null}
            {actions}
            {panelKey ? (
                <CaptainPanelToggle panelKey={panelKey} />
            ) : (
                <Tooltip>
                    <Button
                        aria-label={artifactVisible ? 'Hide workspace' : 'Show workspace'}
                        aria-pressed={artifactVisible}
                        isIconOnly
                        onPress={onToggleArtifacts}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon aria-hidden="true" icon={SidebarRightIcon} size={shellBandIconSize} />
                    </Button>
                    <Tooltip.Content>
                        {artifactVisible ? 'Hide workspace' : 'Show workspace'}
                    </Tooltip.Content>
                </Tooltip>
            )}
        </SectionHeader>
    );
}

export function ChatTopbarIdentity({ mark, name }: { mark: React.ReactNode; name: string }) {
    return (
        <div className="flex min-w-0 items-center gap-2">
            {mark}
            <h1 className="min-w-0 truncate text-sm font-semibold">{name}</h1>
        </div>
    );
}

export function ChatTopbarMeta({
    chat,
}: {
    chat: Pick<Chat, 'archivedAt' | 'kind' | 'peerAgentRetired'>;
}) {
    if (chat.kind === 'captain' && chat.peerAgentRetired) {
        return <Chip size="sm">Retired</Chip>;
    }
    if (chat.archivedAt) {
        return <Chip size="sm">Archived</Chip>;
    }
    return null;
}
