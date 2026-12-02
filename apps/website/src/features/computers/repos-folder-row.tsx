import type { ReposFolder } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import { useState } from 'react';
import {
    type RepoFolderTarget,
    useSetReposFolder,
} from '../../hooks/servers/use-computer-repo-folders.ts';
import { SettingsFact } from '../settings/layout/settings-text.tsx';
import { reposFolderValue } from './computer-repos-model.ts';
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

    return (
        <>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Repos folder</ItemCard.Title>
                    <ItemCard.Description>Where Haus clones repos it needs.</ItemCard.Description>
                </ItemCard.Content>
                <ItemCard.Action className="flex items-center gap-2">
                    <SettingsFact
                        className="block max-w-60 truncate"
                        title={reposFolder.path ?? undefined}
                    >
                        {reposFolderValue(reposFolder)}
                    </SettingsFact>
                    {canEdit ? (
                        <Button
                            isDisabled={!isOnline}
                            onPress={() => setEditing(true)}
                            size="sm"
                            variant="secondary"
                        >
                            Change
                        </Button>
                    ) : null}
                </ItemCard.Action>
            </ItemCard>
            <FolderPathDialog
                confirmLabel="Use folder"
                currentPath={reposFolder.path}
                description="New clones go here. Existing clones stay where they are."
                heading="Change repos folder"
                initialPath=""
                onClose={() => setEditing(false)}
                open={editing}
                picks={picks}
                save={(next) => setFolder.mutateAsync({ ...target, path: next })}
                saveDefault={
                    reposFolder.kind === 'chosen'
                        ? () => setFolder.mutateAsync({ ...target, path: null })
                        : undefined
                }
            />
        </>
    );
}
