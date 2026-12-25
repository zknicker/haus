import { ContextMenu } from '@heroui-pro/react';
import { Label } from '@heroui/react';
import { LayoutRightIcon, LinkSquare02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type DesktopPaneCommands,
    useOptionalDesktopPanes,
} from '../../hooks/desktop-panes/desktop-panes-context.ts';

export const openInNewWindowKey = 'open-new-window';
export const openOnRightKey = 'open-on-right';

export type ElsewhereOpeners = Pick<DesktopPaneCommands, 'openInNewWindow' | 'openOnRight'>;

export function useElsewhereOpeners() {
    return useOptionalDesktopPanes() satisfies ElsewhereOpeners | null;
}

export function runElsewhereItem(openers: ElsewhereOpeners | null, key: React.Key, path: string) {
    if (openers && key === openInNewWindowKey) {
        openers.openInNewWindow(path);
        return true;
    }
    if (openers && key === openOnRightKey) {
        openers.openOnRight({ kind: 'app', path });
        return true;
    }
    return false;
}

export function ElsewhereItems() {
    return (
        <>
            <ContextMenu.Item id={openOnRightKey} textValue="Open on the right">
                <Icon aria-hidden="true" icon={LayoutRightIcon} size={16} />
                <Label>Open on the right</Label>
            </ContextMenu.Item>
            <ContextMenu.Item id={openInNewWindowKey} textValue="Open in new window">
                <Icon aria-hidden="true" icon={LinkSquare02Icon} size={16} />
                <Label>Open in new window</Label>
            </ContextMenu.Item>
        </>
    );
}
