import type { RepoFolder, RepoFolderState } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button, Dropdown, Label, toast } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type RepoFolderTarget,
    useChangeRepoFolder,
    useRemoveRepoFolder,
} from '../../hooks/servers/use-computer-repo-folders.ts';
import { writeClipboardText } from '../../lib/clipboard.ts';
import { SettingsStatusChip, SettingsStatusTitle } from '../settings/layout/settings-row-title.tsx';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { repoFolderDescription, repoFolderIssue } from './computer-repos-model.ts';
import { FolderPathDialog } from './folder-path-dialog.tsx';
import { RemoveCloneDialog } from './remove-clone-dialog.tsx';

export interface RepoFolderAccess {
    canEdit: boolean;
    canRemove: boolean;
    isOnline: boolean;
    picks: boolean;
}

export function ComputerRepoFolderRow({
    access,
    deviceName,
    folder,
    state,
    target,
}: {
    access: RepoFolderAccess;
    deviceName: string;
    folder: RepoFolder;
    state: RepoFolderState | null;
    target: RepoFolderTarget;
}) {
    const remove = useRemoveRepoFolder(target);
    const change = useChangeRepoFolder(target);
    const [dialog, setDialog] = useState<'change' | 'remove-clone' | null>(null);
    const issue = repoFolderIssue(state);
    const description = repoFolderDescription(folder);
    const unlink = () => remove.mutate({ ...target, repository: folder.repository });

    return (
        <>
            <ItemCard>
                <ItemCard.Content>
                    <SettingsStatusTitle
                        status={
                            issue ? (
                                <SettingsStatusChip color="warning">{issue}</SettingsStatusChip>
                            ) : null
                        }
                    >
                        {folder.repository}
                    </SettingsStatusTitle>
                    <ItemCard.Description title={folder.path}>{description}</ItemCard.Description>
                    <SettingsRowError>{dialog ? null : remove.error?.message}</SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <Dropdown>
                        <Button
                            aria-label={`${folder.repository} actions`}
                            isIconOnly
                            isPending={remove.isPending && dialog === null}
                            size="sm"
                            variant="ghost"
                        >
                            <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                        </Button>
                        <Dropdown.Popover placement="bottom end">
                            <Dropdown.Menu
                                onAction={(key) => {
                                    if (key === 'change') {
                                        setDialog('change');
                                    }
                                    if (key === 'copy') {
                                        void copyPath(folder.path);
                                    }
                                    if (key === 'unlink') {
                                        unlink();
                                    }
                                    if (key === 'remove-clone') {
                                        remove.reset();
                                        setDialog('remove-clone');
                                    }
                                }}
                            >
                                {folder.kind === 'linked' && access.canEdit ? (
                                    <Dropdown.Item
                                        id="change"
                                        isDisabled={!access.isOnline}
                                        textValue="Change folder…"
                                    >
                                        <Label>Change folder…</Label>
                                    </Dropdown.Item>
                                ) : null}
                                <Dropdown.Item id="copy" textValue="Copy path">
                                    <Label>Copy path</Label>
                                </Dropdown.Item>
                                {access.canRemove ? (
                                    <Dropdown.Item
                                        id={folder.kind === 'linked' ? 'unlink' : 'remove-clone'}
                                        isDisabled={remove.isPending}
                                        textValue={
                                            folder.kind === 'linked' ? 'Unlink' : 'Remove clone'
                                        }
                                        variant="danger"
                                    >
                                        <Label>
                                            {folder.kind === 'linked' ? 'Unlink' : 'Remove clone'}
                                        </Label>
                                    </Dropdown.Item>
                                ) : null}
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown>
                </ItemCard.Action>
            </ItemCard>
            <FolderPathDialog
                confirmLabel="Change folder"
                description={`Point ${folder.repository} at another checkout of it on ${deviceName}.`}
                heading="Change folder"
                initialPath={folder.path}
                onClose={() => setDialog(null)}
                open={dialog === 'change'}
                picks={access.picks}
                save={(path) =>
                    change.mutateAsync({ ...target, path, repository: folder.repository })
                }
            />
            <RemoveCloneDialog
                deviceName={deviceName}
                error={remove.error?.message ?? null}
                isPending={remove.isPending}
                onClose={() => setDialog(null)}
                onConfirm={() =>
                    remove.mutate(
                        { ...target, repository: folder.repository },
                        { onSuccess: () => setDialog(null) }
                    )
                }
                open={dialog === 'remove-clone'}
                path={folder.path}
                repository={folder.repository}
            />
        </>
    );
}

async function copyPath(path: string) {
    try {
        await writeClipboardText(path);
        toast.success('Path copied');
    } catch (error) {
        toast.danger('Could not copy the path', {
            description: error instanceof Error ? error.message : undefined,
        });
    }
}
