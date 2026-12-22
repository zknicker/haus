import type { GithubInstallation } from '@haus/api';
import { AddRepoDialog } from '../repos/add-repo-dialog.tsx';
import { ReachableRepos } from '../repos/reachable-repos.tsx';
import { RepoRemoveDialog } from '../repos/repo-remove-dialog.tsx';
import type { GithubOrgSection } from './github-org-sections.ts';
import { GithubUnlinkDialog } from './github-unlink-dialog.tsx';

export interface GithubDialogTargets {
    adding: string | null;
    removing: string | null;
    unlinking: GithubInstallation | null;
}

export const noDialogTargets = {
    adding: null,
    removing: null,
    unlinking: null,
} satisfies GithubDialogTargets;

export function GithubDialogs({
    connectionId,
    onClose,
    sections,
    serverId,
    targets,
}: {
    connectionId: string | null;
    onClose: () => void;
    sections: readonly GithubOrgSection[];
    serverId: string;
    targets: GithubDialogTargets;
}) {
    const reachable = sections.filter(
        ({ install }) => install.kind === 'installed' && install.issue !== 'suspended'
    );
    return (
        <>
            {reachable.map(({ owner }) => (
                <ReachableRepos key={owner} owner={owner} serverId={serverId} />
            ))}
            <AddRepoDialog
                isLinked={reachable.some(({ owner }) => owner === targets.adding)}
                onClose={onClose}
                owner={targets.adding}
                serverId={serverId}
            />
            <RepoRemoveDialog onClose={onClose} repository={targets.removing} serverId={serverId} />
            {connectionId ? (
                <GithubUnlinkDialog
                    connectionId={connectionId}
                    installation={targets.unlinking}
                    onClose={onClose}
                    serverId={serverId}
                />
            ) : null}
        </>
    );
}
