import type { ReposFolder } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type RepoFolderTarget,
    useSetReposFolder,
} from '../../hooks/servers/use-computer-repo-folders.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { reposFolderDescription } from './computer-repos-model.ts';
import { copyFolderPath } from './copy-folder-path.ts';
import { FolderPathDialog } from './folder-path-dialog.tsx';

export function ReposFolderRow({
    canEdit,
    isOnline,
    picks,
    reposFolder,
    target,
}: {
    canEdit: boolean;
    isOnline: boolean;
    picks: boolean;
    reposFolder: ReposFolder;
    target: RepoFolderTarget;
}) {
    const setFolder = useSetReposFolder(target);
    const [editing, setEditing] = useState(false);
    const description = reposFolderDescription(reposFolder);
    const { path } = reposFolder;

    return (
        <>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Repos folder</ItemCard.Title>
                    <ItemCard.Description title={description}>{description}</ItemCard.Description>
                    <SettingsRowError>{editing ? null : setFolder.error?.message}</SettingsRowError>
                </ItemCard.Content>
                {canEdit || path ? (
                    <ItemCard.Action>
                        <Dropdown>
                            <Button
                                aria-label="Repos folder actions"
                                isIconOnly
                                isPending={setFolder.isPending && !editing}
                                size="sm"
                                variant="ghost"
                            >
                                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                            </Button>
                            <Dropdown.Popover placement="bottom end">
                                <Dropdown.Menu
                                    onAction={(key) => {
                                        if (key === 'change') {
                                            setFolder.reset();
                                            setEditing(true);
                                        }
                                        if (key === 'copy' && path) {
                                            void copyFolderPath(path);
                                        }
                                        if (key === 'default') {
                                            setFolder.mutate({ ...target, path: null });
                                        }
                                    }}
                                >
                                    {canEdit ? (
                                        <Dropdown.Item
                                            id="change"
                                            isDisabled={!isOnline}
                                            textValue="Change folder…"
                                        >
                                            <Label>Change folder…</Label>
                                        </Dropdown.Item>
                                    ) : null}
                                    {path ? (
                                        <Dropdown.Item id="copy" textValue="Copy path">
                                            <Label>Copy path</Label>
                                        </Dropdown.Item>
                                    ) : null}
                                    {canEdit && reposFolder.kind === 'chosen' ? (
                                        <Dropdown.Item id="default" textValue="Use default">
                                            <Label>Use default</Label>
                                        </Dropdown.Item>
                                    ) : null}
                                </Dropdown.Menu>
                            </Dropdown.Popover>
                        </Dropdown>
                    </ItemCard.Action>
                ) : null}
            </ItemCard>
            <FolderPathDialog
                confirmLabel="Use folder"
                description="Haus clones repositories it needs here. Existing clones stay where they are."
                heading="Change repos folder"
                initialPath={reposFolder.kind === 'chosen' ? reposFolder.path : ''}
                onClose={() => setEditing(false)}
                open={editing}
                picks={picks}
                save={(next) => setFolder.mutateAsync({ ...target, path: next })}
            />
        </>
    );
}
