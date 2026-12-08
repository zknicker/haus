import { ContextMenu } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import {
    Folder01Icon,
    FolderAddIcon,
    FolderRemoveIcon,
    FolderTransferIcon,
    MoreHorizontalIcon,
    Tick02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { createContext, use } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import type { CaptainFolderActions } from '../../hooks/members/use-captain-folders.ts';
import type { CaptainFolderGroup } from './captain-groups.ts';

export interface CaptainFolderMenuValue {
    actions: CaptainFolderActions;
    folders: readonly CaptainFolderGroup[];
    folderIdByAgent: ReadonlyMap<string, string>;
    openCreate: (agentId?: string) => void;
    openRename: (folder: CaptainFolderGroup) => void;
}

export const CaptainFolderMenuContext = createContext<CaptainFolderMenuValue | null>(null);

export function CaptainFolderSubmenu({ agentId }: { agentId: string }) {
    const menu = use(CaptainFolderMenuContext);
    if (!menu) {
        return null;
    }
    const current = menu.folderIdByAgent.get(agentId) ?? null;
    const onAction = (key: React.Key) => {
        const id = String(key);
        if (id === newFolderKey) {
            menu.openCreate(agentId);
        } else if (id === removeKey) {
            menu.actions.move(agentId, null);
        } else if (id !== current) {
            menu.actions.move(agentId, id);
        }
    };
    return (
        <ContextMenu.SubmenuTrigger>
            <ContextMenu.Item id="move-to-folder" textValue="Move to folder">
                <Icon aria-hidden="true" icon={FolderTransferIcon} size={16} />
                <Label>Move to folder</Label>
                <ContextMenu.SubmenuIndicator />
            </ContextMenu.Item>
            <ContextMenu.Popover>
                <ContextMenu.Menu aria-label="Move to folder" onAction={onAction}>
                    {menu.folders.map((folder) => (
                        <ContextMenu.Item id={folder.id} key={folder.id} textValue={folder.name}>
                            <Icon aria-hidden="true" icon={Folder01Icon} size={16} />
                            <Label>{folder.name}</Label>
                            {folder.id === current ? (
                                <Icon aria-hidden="true" icon={Tick02Icon} size={16} />
                            ) : null}
                        </ContextMenu.Item>
                    ))}
                    {menu.folders.length > 0 ? <ContextMenu.Separator /> : null}
                    <ContextMenu.Item id={newFolderKey} textValue="New folder">
                        <Icon aria-hidden="true" icon={FolderAddIcon} size={16} />
                        <Label>New folder…</Label>
                    </ContextMenu.Item>
                    {current ? (
                        <ContextMenu.Item id={removeKey} textValue="Remove from folder">
                            <Icon aria-hidden="true" icon={FolderRemoveIcon} size={16} />
                            <Label>Remove from folder</Label>
                        </ContextMenu.Item>
                    ) : null}
                </ContextMenu.Menu>
            </ContextMenu.Popover>
        </ContextMenu.SubmenuTrigger>
    );
}

export function CaptainsSectionMenu({ onNewFolder }: { onNewFolder: () => void }) {
    return (
        <Dropdown>
            <Button
                aria-label="Captains actions"
                className="capy-section-action"
                isIconOnly
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu aria-label="Captains actions" onAction={onNewFolder}>
                    <Dropdown.Item id={newFolderKey} textValue="New folder">
                        <Icon aria-hidden="true" icon={FolderAddIcon} size={16} />
                        <Label>New folder</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

const newFolderKey = 'folder:new';
const removeKey = 'folder:remove';
