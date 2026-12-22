import type { Chat } from '@haus/api';
import { toast } from '@heroui/react';
import * as React from 'react';
import {
    useChannelArchived,
    useChannelDelete,
} from '../../../hooks/servers/use-channel-lifecycle.ts';
import { useServer } from '../../../hooks/servers/use-server.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { savedOrThrow } from '../../../lib/instant-write.ts';
import { projectRefusalCode } from '../../../lib/project-homes.ts';
import { DeleteDialog } from '../../../routes/app/delete-dialog.tsx';
import { ChannelAppearanceDialog } from '../../chats/channel-appearance-dialog.tsx';
import { ChannelDetailsDialog } from '../../chats/channel-details-dialog.tsx';
import {
    type ProjectRehomeAction,
    ProjectRehomeDialog,
} from '../../chats/project-rehome-dialog.tsx';

export interface ChatActionRoutes {
    openFiles?: (chatId: string) => void;
}

export interface ChannelActions {
    canManage: boolean;
    dialogs: React.ReactNode;
    filesAvailable: boolean;
    run: (chat: Chat, key: React.Key) => void;
}

type ChannelEditDialog = 'appearance' | 'rename';

export function useChannelActions({
    onDeleted,
    openFiles,
    openSettings,
    slug,
}: ChatActionRoutes & {
    onDeleted?: (chat: Chat) => void;
    openSettings: (chatId: string) => void;
    slug: string;
}) {
    const role = useServer(slug).data?.role;
    const { project } = hausTrpc.useUtils();
    const { setArchived } = useChannelArchived();
    const deleteChannel = useChannelDelete();
    const [editDialog, setEditDialog] = React.useState<{
        chat: Chat;
        kind: ChannelEditDialog;
    } | null>(null);
    const [deleting, setDeleting] = React.useState<Chat | null>(null);
    const [rehoming, setRehoming] = React.useState<{
        action: ProjectRehomeAction;
        chat: Chat;
    } | null>(null);

    const hasCaptains = (chat: Chat) =>
        project.list
            .getData({ serverId: chat.serverId })
            ?.some(({ chatId, homeAgentIds }) => chatId === chat.id && homeAgentIds.length > 0);
    const moveProject = async (chat: Chat, archived: boolean) => {
        const outcome = await setArchived(chat, archived);
        if (outcome.saved) {
            toast.success(archived ? 'Project archived' : 'Project restored');
        }
        return outcome;
    };
    const deleteProject = (chat: Chat) =>
        deleteChannel
            .mutateAsync({
                chatId: chat.id,
                confirmation: chat.name ?? '',
                serverId: chat.serverId,
            })
            .then(() => onDeleted?.(chat));

    const run = (chat: Chat, key: React.Key) => {
        if (key === 'files') {
            openFiles?.(chat.id);
            return;
        }
        if (key === 'settings') {
            openSettings(chat.id);
            return;
        }
        if (key === 'rename' || key === 'appearance') {
            setEditDialog({ chat, kind: key });
            return;
        }
        if (key === 'delete') {
            deleteChannel.reset();
            setDeleting(chat);
            return;
        }
        if (key !== 'archive' && key !== 'restore') {
            return;
        }
        if (key === 'archive' && hasCaptains(chat)) {
            setRehoming({ action: 'archive', chat });
            return;
        }
        void moveProject(chat, key === 'archive').then((outcome) => {
            if (outcome.saved || !outcome.error) {
                return;
            }
            if (projectRefusalCode(outcome.error) === 'PROJECT_HAS_AGENTS') {
                setRehoming({ action: 'archive', chat });
                return;
            }
            toast.danger('Project update failed', { description: outcome.error.message });
        });
    };

    const closeEditDialog = () => setEditDialog(null);
    const dialogs = (
        <>
            {editDialog?.kind === 'rename' ? (
                <ChannelDetailsDialog chat={editDialog.chat} onClose={closeEditDialog} />
            ) : null}
            {editDialog?.kind === 'appearance' ? (
                <ChannelAppearanceDialog chat={editDialog.chat} onClose={closeEditDialog} />
            ) : null}
            {rehoming ? (
                <ProjectRehomeDialog
                    action={rehoming.action}
                    chat={rehoming.chat}
                    onClose={() => setRehoming(null)}
                    onContinue={() =>
                        rehoming.action === 'archive'
                            ? savedOrThrow(moveProject(rehoming.chat, true))
                            : deleteProject(rehoming.chat)
                    }
                />
            ) : null}
            {deleting ? (
                <DeleteDialog
                    confirmation={deleting.name ?? ''}
                    description="This permanently deletes the project, its messages, claims, reminders, reactions, and attachments. This cannot be undone."
                    error={deleteChannel.error?.message}
                    onConfirm={() => {
                        deleteProject(deleting)
                            .then(() => setDeleting(null))
                            .catch((error: unknown) => {
                                if (projectRefusalCode(error) === 'PROJECT_HAS_AGENTS') {
                                    setDeleting(null);
                                    setRehoming({ action: 'delete', chat: deleting });
                                }
                            });
                    }}
                    onOpenChange={(isOpen) => {
                        if (!isOpen) {
                            setDeleting(null);
                        }
                    }}
                    pending={deleteChannel.isPending}
                    title="Delete project"
                />
            ) : null}
        </>
    );

    return {
        canManage: role === 'owner' || role === 'admin',
        dialogs,
        filesAvailable: Boolean(openFiles),
        run,
    } satisfies ChannelActions;
}
