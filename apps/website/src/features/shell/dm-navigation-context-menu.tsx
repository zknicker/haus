import { ContextMenu } from '@heroui-pro/react';
import { Dropdown, Label, Separator } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopPageOpeners } from '../../hooks/desktop-panes/use-desktop-page-openers.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { DmContextMenuItems } from '../servers/chat/chat-context-menu-items.tsx';
import { useDmActions } from '../servers/chat/use-dm-actions.ts';
import { ElsewhereItems, runElsewhereItem, useElsewhereOpeners } from './open-elsewhere-items.tsx';
import { RowMoreActions } from './row-more-actions.tsx';

export function DmNavigationContextMenu({
    agentId,
    chatId,
    chatName,
    children,
    href,
    moveMenu,
    peer = 'agent',
}: {
    agentId: string | null;
    chatId: string | null;
    chatName: string;
    children: React.ReactNode;
    href: string;
    moveMenu?: React.ReactNode;
    peer?: 'agent' | 'person';
}) {
    const navigate = useSidebarNavigate();
    const openers = useDesktopPageOpeners();
    const actions = useDmActions({ openFiles: openers?.openFiles });
    const elsewhere = useElsewhereOpeners();
    const onAction = (key: React.Key) => {
        if (key === 'open') {
            navigate(href);
            return;
        }
        if (!runElsewhereItem(elsewhere, key, href)) {
            actions.run({ agentId, chatId }, key);
        }
    };

    const items = (
        <>
            <ContextMenu.Item id="open" textValue={`Open ${chatName}`}>
                <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={16} />
                <Label>Open chat</Label>
            </ContextMenu.Item>
            {elsewhere ? <ElsewhereItems /> : null}
            {moveMenu}
            {peer === 'agent' || actions.filesAvailable ? <Separator /> : null}
            <DmContextMenuItems
                files={actions.filesAvailable}
                hasAgent={agentId !== null}
                hasChat={Boolean(chatId)}
                peer={peer}
            />
        </>
    );

    return (
        <>
            <ContextMenu>
                <ContextMenu.Trigger className="flex min-w-0 flex-1 items-center gap-3">
                    {children}
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <ContextMenu.Menu onAction={onAction}>{items}</ContextMenu.Menu>
                </ContextMenu.Popover>
            </ContextMenu>
            <RowMoreActions
                label={chatName}
                menu={
                    <Dropdown.Menu aria-label={`${chatName} actions`} onAction={onAction}>
                        {items}
                    </Dropdown.Menu>
                }
            />
        </>
    );
}
