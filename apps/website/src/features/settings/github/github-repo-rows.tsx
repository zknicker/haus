import { Separator } from '@heroui/react';
import { Fragment } from 'react';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { RepoRow } from '../repos/repo-row.tsx';
import { githubCandidateDescription } from './github-installation-model.ts';
import type { GithubOrgSection } from './github-org-sections.ts';

export function GithubRepoRows({
    canManage,
    onRemove,
    section: { install, repos },
}: {
    canManage: boolean;
    onRemove: (repository: string) => void;
    section: GithubOrgSection;
}) {
    if (repos.length === 0) {
        return (
            <SettingsEmptyRow>
                {install.kind === 'linkable'
                    ? githubCandidateDescription(install.candidate)
                    : 'No repositories added yet.'}
            </SettingsEmptyRow>
        );
    }
    return repos.map((repo, index) => (
        <Fragment key={repo.repository}>
            {index > 0 ? <Separator /> : null}
            <RepoRow canManage={canManage} onRemove={() => onRemove(repo.repository)} repo={repo} />
        </Fragment>
    ));
}
