import type { Chat } from '@haus/api';
import { Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    ArchiveIcon,
    ArchiveRestoreIcon,
    Delete02Icon,
    Edit02Icon,
    Logout01Icon,
    UserAdd01Icon,
    UserGroupIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { ChatSurfaceItems } from './chat-surface-items.tsx';
import type { ChannelActions } from './use-channel-actions.tsx';

export function ChannelActionsMenu({ actions, chat }: { actions: ChannelActions; chat: Chat }) {
    const joined = actions.isMember(chat);
    return (
        <Dropdown.Menu onAction={(key) => actions.run(chat, key)}>
            <Dropdown.Section>
                <Header>Channel</Header>
                <Dropdown.Item id="members" textValue="Members">
                    <Icon aria-hidden="true" icon={UserGroupIcon} size={16} />
                    <Label>Members…</Label>
                </Dropdown.Item>
                <Dropdown.Item id="rename" textValue="Rename">
                    <Icon aria-hidden="true" icon={Edit02Icon} size={16} />
                    <Label>Rename…</Label>
                </Dropdown.Item>
            </Dropdown.Section>
            <Separator />
            <Dropdown.Section>
                <Header>Content</Header>
                <ChatSurfaceItems />
            </Dropdown.Section>
            <Separator />
            <Dropdown.Section>
                <Header>Actions</Header>
                <Dropdown.Item
                    id={joined ? 'leave' : 'join'}
                    key={joined ? 'leave' : 'join'}
                    textValue={joined ? 'Leave channel' : 'Join channel'}
                >
                    <Icon
                        aria-hidden="true"
                        icon={joined ? Logout01Icon : UserAdd01Icon}
                        size={16}
                    />
                    <Label>{joined ? 'Leave channel' : 'Join channel'}</Label>
                </Dropdown.Item>
                <Dropdown.Item
                    id={chat.archivedAt ? 'restore' : 'archive'}
                    key={chat.archivedAt ? 'restore' : 'archive'}
                    textValue={chat.archivedAt ? 'Restore channel' : 'Archive channel'}
                >
                    <Icon
                        aria-hidden="true"
                        icon={chat.archivedAt ? ArchiveRestoreIcon : ArchiveIcon}
                        size={16}
                    />
                    <Label>{chat.archivedAt ? 'Restore channel' : 'Archive channel'}</Label>
                </Dropdown.Item>
                {actions.canDelete ? (
                    <Dropdown.Item id="delete" textValue="Delete channel" variant="danger">
                        <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                        <Label>Delete channel</Label>
                    </Dropdown.Item>
                ) : null}
            </Dropdown.Section>
        </Dropdown.Menu>
    );
}
