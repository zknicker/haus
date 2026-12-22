import { ItemCardGroup } from '@heroui-pro/react';
import { Building06Icon } from '@hugeicons-pro/core-stroke-rounded';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import {
    GithubActionsMenu,
    GithubInstallationMenuItems,
    GithubInstallButton,
    type GithubOrgActions,
} from './github-install-actions.tsx';
import { type GithubOrgSection, githubOrgIssueText } from './github-org-sections.ts';
import { GithubRepoRows } from './github-repo-rows.tsx';

export function GithubOrgSectionView({
    actions,
    canManage,
    connectionId,
    section,
    serverId,
}: {
    actions: GithubOrgActions;
    canManage: boolean;
    connectionId: string | null;
    section: GithubOrgSection;
    serverId: string;
}) {
    const { install, owner, repos } = section;
    return (
        <ConnectionSection
            action={
                canManage ? (
                    <div className="flex items-center gap-1">
                        {install.kind === 'installed' ? (
                            <GithubActionsMenu label={`${owner} actions`}>
                                <GithubInstallationMenuItems
                                    installation={install.installation}
                                    onUnlink={actions.unlink}
                                />
                            </GithubActionsMenu>
                        ) : null}
                        <GithubInstallButton
                            actions={actions}
                            connectionId={connectionId}
                            section={section}
                            serverId={serverId}
                        />
                    </div>
                ) : null
            }
            count={repos.length > 0 ? repos.length : undefined}
            description={githubOrgIssueText(install, connectionId !== null)}
            icon={Building06Icon}
            title={owner}
        >
            <ItemCardGroup>
                <GithubRepoRows
                    canManage={canManage}
                    onRemove={actions.removeRepository}
                    section={section}
                />
            </ItemCardGroup>
        </ConnectionSection>
    );
}
