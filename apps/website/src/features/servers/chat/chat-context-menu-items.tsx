import type { Chat } from '@haus/api';
import { ContextMenu } from '@heroui-pro/react';
import { Label, Separator } from '@heroui/react';
import {
    ArchiveIcon,
    ArchiveRestoreIcon,
    Delete02Icon,
    Edit02Icon,
    Logout01Icon,
    UserAdd01Icon,
    UserCircleIcon,
    UserGroupIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { ChatContextSurfaceItems } from './chat-surface-items.tsx';
import type { ChannelActions } from './use-channel-actions.tsx';

export function ChannelContextMenuItems({
    actions,
    chat,
}: {
    actions: ChannelActions;
    chat: Chat;
}) {
    const archived = Boolean(chat.archivedAt);
    const joined = actions.isMember(chat);
    return (
        <>
            <ContextMenu.Item id="members" textValue="Members">
                <Icon aria-hidden="true" icon={UserGroupIcon} size={16} />
                <Label>Members…</Label>
            </ContextMenu.Item>
            <ContextMenu.Item id="rename" textValue="Rename">
                <Icon aria-hidden="true" icon={Edit02Icon} size={16} />
                <Label>Rename…</Label>
            </ContextMenu.Item>
            {actions.filesAvailable ? (
                <>
                    <Separator />
                    <ChatContextSurfaceItems />
                </>
            ) : null}
            <Separator />
            <ContextMenu.Item
                id={joined ? 'leave' : 'join'}
                key={joined ? 'leave' : 'join'}
                textValue={joined ? 'Leave channel' : 'Join channel'}
            >
                <Icon aria-hidden="true" icon={joined ? Logout01Icon : UserAdd01Icon} size={16} />
                <Label>{joined ? 'Leave channel' : 'Join channel'}</Label>
            </ContextMenu.Item>
            <ContextMenu.Item
                id={archived ? 'restore' : 'archive'}
                key={archived ? 'restore' : 'archive'}
                textValue={archived ? 'Restore channel' : 'Archive channel'}
            >
                <Icon
                    aria-hidden="true"
                    icon={archived ? ArchiveRestoreIcon : ArchiveIcon}
                    size={16}
                />
                <Label>{archived ? 'Restore channel' : 'Archive channel'}</Label>
            </ContextMenu.Item>
            {actions.canDelete ? (
                <ContextMenu.Item id="delete" textValue="Delete channel" variant="danger">
                    <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                    <Label>Delete channel</Label>
                </ContextMenu.Item>
            ) : null}
        </>
    );
}

export function DmContextMenuItems({
    files,
    hasAgent,
    hasChat,
    peer = 'agent',
}: {
    files: boolean;
    hasAgent: boolean;
    hasChat: boolean;
    peer?: 'agent' | 'person';
}) {
    return (
        <>
            {peer === 'agent' ? (
                <ContextMenu.Item id="profile" isDisabled={!hasAgent} textValue="Profile">
                    <Icon aria-hidden="true" icon={UserCircleIcon} size={16} />
                    <Label>Profile</Label>
                </ContextMenu.Item>
            ) : null}
            {files ? (
                <>
                    {peer === 'agent' ? <ContextMenu.Separator /> : null}
                    <ChatContextSurfaceItems isDisabled={!hasChat} />
                </>
            ) : null}
        </>
    );
}
