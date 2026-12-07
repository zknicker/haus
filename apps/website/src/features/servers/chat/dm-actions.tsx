import type { Agent } from '@haus/api';
import { ContextMenu } from '@heroui-pro/react';
import { Button, Dropdown, Header, Label, Separator, Tooltip } from '@heroui/react';
import { MoreHorizontalIcon, UserCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { DmContextMenuItems } from './chat-context-menu-items.tsx';
import { ChatSurfaceItems } from './chat-surface-items.tsx';
import { useDmActions } from './use-dm-actions.ts';

/** The web topbar's DM ••• menu (desktop moves it onto the sidebar row and the tab). */
export function DmActions({
    content,
    chatName,
    peerAgent,
}: {
    content: { chatId: string; onOpenFiles: () => void } | null;
    chatName: string;
    peerAgent: Agent | null;
}) {
    const actions = useDmActions({ openFiles: content?.onOpenFiles });
    const runAction = (key: React.Key) =>
        actions.run({ agentId: peerAgent?.id ?? null, chatId: content?.chatId ?? null }, key);

    return (
        <ContextMenu>
            <ContextMenu.Trigger className="min-w-0">
                <Dropdown>
                    <Tooltip>
                        <Button
                            aria-label={`${chatName} — chat actions`}
                            isIconOnly
                            size="sm"
                            variant="ghost"
                        >
                            <Icon
                                aria-hidden="true"
                                className="text-muted"
                                icon={MoreHorizontalIcon}
                                size={15}
                            />
                        </Button>
                        <Tooltip.Content>Chat actions</Tooltip.Content>
                    </Tooltip>
                    <Dropdown.Popover placement="bottom end">
                        <Dropdown.Menu onAction={runAction}>
                            <Dropdown.Section>
                                <Header>Captain</Header>
                                <Dropdown.Item
                                    id="profile"
                                    isDisabled={!peerAgent}
                                    textValue="Profile"
                                >
                                    <Icon aria-hidden="true" icon={UserCircleIcon} size={16} />
                                    <Label>Profile</Label>
                                </Dropdown.Item>
                            </Dropdown.Section>
                            <Separator />
                            <Dropdown.Section>
                                <Header>Content</Header>
                                <ChatSurfaceItems isDisabled={!content} />
                            </Dropdown.Section>
                        </Dropdown.Menu>
                    </Dropdown.Popover>
                </Dropdown>
            </ContextMenu.Trigger>
            <ContextMenu.Popover>
                <ContextMenu.Menu onAction={runAction}>
                    <DmContextMenuItems
                        files
                        hasAgent={Boolean(peerAgent)}
                        hasChat={Boolean(content)}
                    />
                </ContextMenu.Menu>
            </ContextMenu.Popover>
        </ContextMenu>
    );
}
