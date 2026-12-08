import { ContextMenu } from '@heroui-pro/react';
import { Label } from '@heroui/react';
import { ArrowUpRight01Icon, PinIcon, PinOffIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopPageOpeners } from '../../hooks/desktop-tabs/use-desktop-page-openers.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { DmContextMenuItems } from '../servers/chat/chat-context-menu-items.tsx';
import { useDmActions } from '../servers/chat/use-dm-actions.ts';
import { RowTabItems, runRowTabItem, useRowTabOpeners } from './open-in-new-tab-item.tsx';

/**
 * A DM row's right-click menu: open it, then every DM action the chat's own
 * menu has (Attachments only on desktop, which opens them as a page). Profile
 * opens the Captain profile modal over the current page.
 */
export function DmNavigationContextMenu({
    agentId,
    chatId,
    chatName,
    children,
    href,
    layout = 'row',
    moveMenu,
    peer = 'agent',
    pin,
}: {
    agentId: string | null;
    chatId: string | null;
    chatName: string;
    children: React.ReactNode;
    href: string;
    layout?: 'row' | 'tile';
    moveMenu?: React.ReactNode;
    peer?: 'agent' | 'person';
    pin?: { pinned: boolean; setPinned: (pinned: boolean) => void };
}) {
    const navigate = useSidebarNavigate();
    const openers = useDesktopPageOpeners();
    const actions = useDmActions({ openFiles: openers?.openFiles });
    const tabOpeners = useRowTabOpeners();
    const onAction = (key: React.Key) => {
        if (key === 'open') {
            navigate(href);
            return;
        }
        if (key === 'pin' && pin) {
            pin.setPinned(!pin.pinned);
            return;
        }
        if (!runRowTabItem(tabOpeners, key, href)) {
            actions.run({ agentId, chatId }, key);
        }
    };

    return (
        <ContextMenu>
            <ContextMenu.Trigger className={triggerLayouts[layout]}>{children}</ContextMenu.Trigger>
            <ContextMenu.Popover>
                <ContextMenu.Menu onAction={onAction}>
                    <ContextMenu.Item id="open" textValue={`Open ${chatName}`}>
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={16} />
                        <Label>Open chat</Label>
                    </ContextMenu.Item>
                    {tabOpeners ? <RowTabItems /> : null}
                    {pin ? (
                        <ContextMenu.Item id="pin" textValue={pin.pinned ? 'Unpin' : 'Pin'}>
                            <Icon
                                aria-hidden="true"
                                icon={pin.pinned ? PinOffIcon : PinIcon}
                                size={16}
                            />
                            <Label>{pin.pinned ? 'Unpin' : 'Pin'}</Label>
                        </ContextMenu.Item>
                    ) : null}
                    {moveMenu}
                    {peer === 'agent' || actions.filesAvailable ? <ContextMenu.Separator /> : null}
                    <DmContextMenuItems
                        files={actions.filesAvailable}
                        hasAgent={agentId !== null}
                        hasChat={Boolean(chatId)}
                        peer={peer}
                    />
                </ContextMenu.Menu>
            </ContextMenu.Popover>
        </ContextMenu>
    );
}

const triggerLayouts = {
    row: 'flex min-w-0 flex-1 items-center gap-3',
    tile: 'contents',
} as const;
