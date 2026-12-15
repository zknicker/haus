import type { RepoFolderState } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { Fragment, useState } from 'react';
import { useRepos } from '../../hooks/repos/use-repos.ts';
import {
    useComputerRepoFolderStates,
    useComputerRepos,
} from '../../hooks/servers/use-computer-repo-folders.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { ComputerRepoFolderRow } from './computer-repo-folder-row.tsx';
import { useFolderPicking } from './folder-path-field.tsx';
import { LinkCheckoutsDialog } from './link-checkouts-dialog.tsx';
import { computerLabel } from './presentation.ts';
import { ReposFolderRow } from './repos-folder-row.tsx';

export function ComputerReposSection({
    computerId,
    serverId,
}: {
    computerId: string;
    serverId: string;
}) {
    const target = { computerId, serverId };
    const computers = useComputers(serverId);
    const computer = computers.data?.find((candidate) => candidate.id === computerId);
    const isOnline = computer
        ? computer.health !== 'offline' && computer.health !== 'update-required'
        : false;
    const repos = useComputerRepos(target);
    const hasFolders = (repos.data?.folders.length ?? 0) > 0;
    const states = useComputerRepoFolderStates(target, isOnline && hasFolders);
    const reported = isOnline ? states.data?.states : undefined;
    const canAddToServer = useRepos(serverId).data?.canManage ?? false;
    const picks = useFolderPicking(serverId, computerId);
    const [linking, setLinking] = useState(false);

    if (!computer || repos.isPending) {
        return null;
    }
    const deviceName = computerLabel(computer);

    return (
        <>
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Repositories</ItemCardGroup.Title>
                    {repos.data?.canEdit ? (
                        <Button
                            isDisabled={!isOnline}
                            onPress={() => setLinking(true)}
                            size="sm"
                            variant="secondary"
                        >
                            Link checkouts
                        </Button>
                    ) : null}
                </ItemCardGroup.Header>
                {repos.data ? (
                    <ItemCardGroup>
                        <ReposFolderRow
                            canEdit={repos.data.canEdit}
                            isOnline={isOnline}
                            picks={picks}
                            reposFolder={repos.data.reposFolder}
                            target={target}
                        />
                        {repos.data.folders.map((folder) => (
                            <Fragment key={folder.repository}>
                                <Separator />
                                <ComputerRepoFolderRow
                                    access={{
                                        canEdit: repos.data.canEdit,
                                        canRemove: repos.data.canRemove,
                                        isOnline,
                                        picks,
                                    }}
                                    deviceName={deviceName}
                                    folder={folder}
                                    state={folderState(reported, folder.path)}
                                    target={target}
                                />
                            </Fragment>
                        ))}
                    </ItemCardGroup>
                ) : null}
                {!repos.data && repos.isError ? (
                    <ItemCardGroup>
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Title>Repositories unavailable</ItemCard.Title>
                                <ItemCard.Description>{repos.error.message}</ItemCard.Description>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <Button
                                    onPress={() => void repos.refetch()}
                                    size="sm"
                                    variant="secondary"
                                >
                                    Try again
                                </Button>
                            </ItemCard.Action>
                        </ItemCard>
                    </ItemCardGroup>
                ) : null}
            </ItemCardGroup>
            <LinkCheckoutsDialog
                canAddToServer={canAddToServer}
                deviceName={deviceName}
                onClose={() => setLinking(false)}
                open={linking}
                picks={picks}
                target={target}
            />
        </>
    );
}

function folderState(
    states: readonly { path: string; state: RepoFolderState }[] | undefined,
    path: string
) {
    return states?.find((candidate) => candidate.path === path)?.state ?? null;
}
