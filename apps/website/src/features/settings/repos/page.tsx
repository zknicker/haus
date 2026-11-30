import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { RepositoryIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment, useState } from 'react';
import { useRepos } from '../../../hooks/repos/use-repos.ts';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { SettingsEmptyState } from '../layout/settings-empty.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { AddRepoDialog } from './add-repo-dialog.tsx';
import { RepoRemoveDialog } from './repo-remove-dialog.tsx';
import { RepoRow } from './repo-row.tsx';
import { reposPageStatus } from './repos-page-status.ts';
import { ReposProblem } from './repos-problem.tsx';

export function ReposSettings({ serverId, serverSlug }: { serverId: string; serverSlug: string }) {
    const repos = useRepos(serverId);
    const status = reposPageStatus({ data: repos.data, error: repos.error });
    const [adding, setAdding] = useState(false);
    const [removing, setRemoving] = useState<string | null>(null);
    const loaded = status.kind === 'empty' || status.kind === 'ready';

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Repositories" />
            {loaded && status.problem ? (
                <ReposProblem
                    canManage={status.canManage}
                    githubPage={serverSettingsSectionRoute(serverSlug, 'github')}
                    problem={status.problem}
                    serverId={serverId}
                />
            ) : null}
            {status.kind === 'empty' ? (
                <SettingsEmptyState
                    action={
                        status.canManage ? (
                            <Button onPress={() => setAdding(true)}>Add repository</Button>
                        ) : null
                    }
                    description="Captains and Tasks can check out the repositories added here."
                    icon={RepositoryIcon}
                    role="status"
                    title="No repositories yet"
                />
            ) : null}
            <ItemCardGroup variant="transparent">
                {status.kind === 'ready' ? (
                    <ItemCardGroup.Header>
                        <ItemCardGroup.Title>
                            Added
                            <span className="text-muted ms-2 tabular-nums">
                                <span className="sr-only"> </span>
                                {status.repos.length}
                            </span>
                        </ItemCardGroup.Title>
                        {status.canManage ? (
                            <Button onPress={() => setAdding(true)} size="sm" variant="secondary">
                                Add repository
                            </Button>
                        ) : null}
                    </ItemCardGroup.Header>
                ) : null}
                {status.kind === 'ready' ? (
                    <ItemCardGroup>
                        {status.repos.map((repo, index) => (
                            <Fragment key={repo.repository}>
                                {index > 0 ? <Separator /> : null}
                                <RepoRow
                                    canManage={status.canManage}
                                    onRemove={() => setRemoving(repo.repository)}
                                    repo={repo}
                                />
                            </Fragment>
                        ))}
                    </ItemCardGroup>
                ) : null}
                {status.kind === 'error' ? (
                    <ItemCardGroup>
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Title>Repositories unavailable</ItemCard.Title>
                                <ItemCard.Description>{status.message}</ItemCard.Description>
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
            <AddRepoDialog onClose={() => setAdding(false)} open={adding} serverId={serverId} />
            <RepoRemoveDialog
                onClose={() => setRemoving(null)}
                repository={removing}
                serverId={serverId}
            />
        </SettingsPageColumn>
    );
}
