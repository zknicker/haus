import { useLocation } from 'react-router-dom';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { useWindowEvent } from '../../hooks/use-window-event.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { storedSidebarOrder } from '../shell/sidebar-order.ts';
import type { CapySidebarSection } from './sidebar-layout.ts';
import { nextUnreadHref, walkRows } from './unread-walk.ts';

export function useUnreadRowWalk({
    sections,
    serverId,
    slug,
}: {
    sections: readonly CapySidebarSection[] | null;
    serverId: string;
    slug: string;
}) {
    const utils = hausTrpc.useUtils();
    const navigate = useSidebarNavigate();
    const { pathname } = useLocation();

    useWindowEvent('keydown', (event) => {
        const direction = walkDirection(event);
        if (!direction || event.defaultPrevented || ignoresTarget(event.target)) {
            return;
        }
        const rows = walkRows({
            captainFolders: utils.captainFolder.list.getData({ serverId })?.folders ?? null,
            captainOrder: storedSidebarOrder('captains', serverId),
            channelOrder: storedSidebarOrder('projects', serverId),
            chats: utils.chat.list.getData({ serverId }) ?? [],
            previews: utils.chat.unreadPreviews.getData({ serverId })?.previews ?? [],
            sections: sections ?? [],
            slug,
        });
        const href = nextUnreadHref(rows, pathname, direction);
        if (href) {
            event.preventDefault();
            navigate(href);
        }
    });
}

function walkDirection(event: KeyboardEvent) {
    if (!event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) {
        return null;
    }
    if (event.key === 'ArrowDown') {
        return 'next' as const;
    }
    return event.key === 'ArrowUp' ? ('previous' as const) : null;
}

const ignoredTargets =
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="alertdialog"]';

function ignoresTarget(target: EventTarget | null) {
    if (target instanceof HTMLElement && target.isContentEditable) {
        return true;
    }
    return target instanceof Element && target.closest(ignoredTargets) !== null;
}
