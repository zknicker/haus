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

    return (
        <>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Repos folder</ItemCard.Title>
                    <ItemCard.Description title={description}>{description}</ItemCard.Description>
                    <SettingsRowError>{editing ? null : setFolder.error?.message}</SettingsRowError>
                </ItemCard.Content>
                {canEdit ? (
                    <ItemCard.Action>
                        <Button
                            isDisabled={!isOnline}
                            onPress={() => {
                                setFolder.reset();
                                setEditing(true);
                            }}
                            size="sm"
                            variant="secondary"
                        >
                            Change…
                        </Button>
                        {reposFolder.kind === 'chosen' ? (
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
                                        onAction={() => setFolder.mutate({ ...target, path: null })}
                                    >
                                        <Dropdown.Item id="default" textValue="Use default">
                                            <Label>Use default</Label>
                                        </Dropdown.Item>
                                    </Dropdown.Menu>
                                </Dropdown.Popover>
                            </Dropdown>
                        ) : null}
                    </ItemCard.Action>
                ) : null}
            </ItemCard>
            <FolderPathDialog
                confirmLabel="Use folder"
                description="Haus clones repositories it needs here. Existing clones stay where they are."
                heading="Change Repos folder"
                initialPath={reposFolder.kind === 'chosen' ? reposFolder.path : ''}
                onClose={() => setEditing(false)}
                open={editing}
                picks={picks}
                save={(path) => setFolder.mutateAsync({ ...target, path })}
            />
        </>
    );
}
