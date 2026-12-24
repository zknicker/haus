import { ContextMenu } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import {
    Delete02Icon,
    MoreHorizontalIcon,
    PencilEdit02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useCollapsed } from '../../hooks/shell/use-collapsed.ts';
import { CaptainFolderMenuContext } from './captain-folder-menu.tsx';
import type { CaptainFolderGroup as Folder } from './captain-groups.ts';
import { CapySectionHeader } from './capy-section.tsx';

export function CaptainFolderGroup({
    children,
    folder,
}: {
    children?: React.ReactNode;
    folder: Folder;
}) {
    const menu = React.use(CaptainFolderMenuContext);
    const [collapsed, toggle] = useCollapsed(`haus.sidebar.captain-folder-collapsed.${folder.id}`);
    const labelId = React.useId();
    const onAction = (key: React.Key) => {
        if (key === 'rename') {
            menu?.openRename(folder);
        } else if (key === 'delete') {
            menu?.actions.remove(folder.id);
        }
    };

    return (
        <section aria-labelledby={labelId} className="flex flex-col gap-1">
            <ContextMenu>
                <ContextMenu.Trigger className="block">
                    <CapySectionHeader
                        actions={<FolderActionsMenu name={folder.name} onAction={onAction} />}
                        collapsed={collapsed}
                        label={folder.name}
                        labelId={labelId}
                        onToggle={toggle}
                        tone="folder"
                    />
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <ContextMenu.Menu aria-label={`${folder.name} actions`} onAction={onAction}>
                        <ContextMenu.Item id="rename" textValue="Rename">
                            <Icon aria-hidden="true" icon={PencilEdit02Icon} size={16} />
                            <Label>Rename</Label>
                        </ContextMenu.Item>
                        <ContextMenu.Item id="delete" textValue="Delete folder" variant="danger">
                            <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                            <Label>Delete folder</Label>
                        </ContextMenu.Item>
                    </ContextMenu.Menu>
                </ContextMenu.Popover>
            </ContextMenu>
            {children && !collapsed ? children : null}
        </section>
    );
}

function FolderActionsMenu({
    name,
    onAction,
}: {
    name: string;
    onAction: (key: React.Key) => void;
}) {
    return (
        <Dropdown>
            <Button
                aria-label={`${name} actions`}
                className="capy-section-action"
                isIconOnly
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label={`${name} actions`} onAction={onAction}>
                    <Dropdown.Item id="rename" textValue="Rename">
                        <Icon aria-hidden="true" icon={PencilEdit02Icon} size={16} />
                        <Label>Rename</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="delete" textValue="Delete folder" variant="danger">
                        <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                        <Label>Delete folder</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
