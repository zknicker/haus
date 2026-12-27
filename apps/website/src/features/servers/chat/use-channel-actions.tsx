import type { Chat } from '@haus/api';
import { toast } from '@heroui/react';
import * as React from 'react';
import {
    useChannelArchived,
    useChannelDelete,
} from '../../../hooks/servers/use-channel-lifecycle.ts';
import { useChannelMembers } from '../../../hooks/servers/use-channel-members.ts';
import { useServer } from '../../../hooks/servers/use-server.ts';
import { isChannelMember } from '../../../lib/channel-membership.ts';
import { DeleteDialog } from '../../../routes/app/delete-dialog.tsx';
import { ChannelMembersDialog } from '../../chats/channel-members-dialog.tsx';
import { ChannelRenameDialog } from '../../chats/channel-rename-dialog.tsx';

export interface ChatActionRoutes {
    openFiles?: (chatId: string) => void;
}

export interface ChannelActions {
    canDelete: boolean;
    dialogs: React.ReactNode;
    filesAvailable: boolean;
    isMember: (chat: Chat) => boolean;
    run: (chat: Chat, key: React.Key) => void;
}

type ChannelDialog = 'delete' | 'members' | 'rename';

export function useChannelActions({
    onDeleted,
    openFiles,
    slug,
}: ChatActionRoutes & {
    onDeleted?: (chat: Chat) => void;
    slug: string;
}) {
    const server = useServer(slug).data;
    const { setArchived } = useChannelArchived(showChannelFailure);
    const members = useChannelMembers(showChannelFailure);
    const deletion = useChannelDelete();
    const [dialog, setDialog] = React.useState<{ chat: Chat; kind: ChannelDialog } | null>(null);
    const closeDialog = () => setDialog(null);

    const run = (chat: Chat, key: React.Key) => {
        switch (key) {
            case 'files':
                openFiles?.(chat.id);
                return;
            case 'members':
            case 'rename':
                setDialog({ chat, kind: key });
                return;
            case 'delete':
                deletion.reset();
                setDialog({ chat, kind: key });
                return;
            case 'join':
                if (server) {
                    void members.add(chat, { agentIds: [], userIds: [server.viewerUserId] });
                }
                return;
            case 'leave':
                if (server) {
                    void members.remove(chat, { userId: server.viewerUserId });
                }
                return;
            case 'archive':
            case 'restore':
                void setArchived(chat, key === 'archive').then((outcome) => {
                    if (outcome.saved) {
                        toast.success(key === 'archive' ? 'Channel archived' : 'Channel restored');
                    }
                });
        }
    };

    const dialogs = (
        <>
            {dialog?.kind === 'members' && server ? (
                <ChannelMembersDialog
                    chat={dialog.chat}
                    onClose={closeDialog}
                    viewerUserId={server.viewerUserId}
                />
            ) : null}
            {dialog?.kind === 'rename' ? (
                <ChannelRenameDialog chat={dialog.chat} onClose={closeDialog} />
            ) : null}
            {dialog?.kind === 'delete' ? (
                <DeleteDialog
                    confirmation={dialog.chat.name ?? ''}
                    description="This permanently deletes the channel, its messages, claims, reminders, reactions, and attachments. This cannot be undone."
                    error={deletion.error?.message}
                    onConfirm={() =>
                        deletion.mutate(
                            {
                                chatId: dialog.chat.id,
                                confirmation: dialog.chat.name ?? '',
                                serverId: dialog.chat.serverId,
                            },
                            {
                                onSuccess: () => {
                                    closeDialog();
                                    onDeleted?.(dialog.chat);
                                },
                            }
                        )
                    }
                    onOpenChange={(isOpen) => {
                        if (!isOpen) {
                            closeDialog();
                        }
                    }}
                    pending={deletion.isPending}
                    title="Delete channel"
                />
            ) : null}
        </>
    );

    return {
        canDelete: server?.role === 'owner' || server?.role === 'admin',
        dialogs,
        filesAvailable: Boolean(openFiles),
        isMember: (chat) => isChannelMember(chat, server?.viewerUserId),
        run,
    } satisfies ChannelActions;
}

function showChannelFailure(error: Error) {
    toast.danger('Channel update failed', { description: error.message });
}
