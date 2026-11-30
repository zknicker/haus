import type { GithubInstallation } from '@haus/api';
import { ItemCardGroup } from '@heroui-pro/react';
import { Button, Dropdown, Label, Separator, Tooltip } from '@heroui/react';
import { Add01Icon, Building06Icon, MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Fragment } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useGithubStartInstall } from '../../../hooks/github/use-github-start-install.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import { RepoRow } from '../repos/repo-row.tsx';
import { githubInstallationSettingsUrl } from './github-installation-model.ts';
import { type GithubOrgSection, githubOrgIssueText } from './github-org-sections.ts';

export interface GithubOrgActions {
    addRepository: (owner: string) => void;
    removeRepository: (repository: string) => void;
    unlink: (installation: GithubInstallation) => void;
}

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
    return (
        <ConnectionSection
            action={
                canManage ? (
                    <HeaderActions
                        actions={actions}
                        connectionId={connectionId}
                        section={section}
                        serverId={serverId}
                    />
                ) : null
            }
            count={section.repos.length > 0 ? section.repos.length : undefined}
            description={githubOrgIssueText(section, connectionId !== null)}
            icon={Building06Icon}
            title={section.owner}
        >
            <ItemCardGroup>
                {section.repos.length === 0 ? (
                    <SettingsEmptyRow>No repositories added yet.</SettingsEmptyRow>
                ) : (
                    section.repos.map((repo, index) => (
                        <Fragment key={repo.repository}>
                            {index > 0 ? <Separator /> : null}
                            <RepoRow
                                canManage={canManage}
                                onRemove={() => actions.removeRepository(repo.repository)}
                                repo={repo}
                            />
                        </Fragment>
                    ))
                )}
            </ItemCardGroup>
        </ConnectionSection>
    );
}

function HeaderActions({
    actions,
    connectionId,
    section,
    serverId,
}: {
    actions: GithubOrgActions;
    connectionId: string | null;
    section: GithubOrgSection;
    serverId: string;
}) {
    if (section.kind === 'not-installed') {
        return connectionId ? (
            <InstallButton connectionId={connectionId} serverId={serverId} />
        ) : null;
    }
    const { installation, owner } = section;
    return (
        <div className="flex items-center gap-1">
            <Dropdown>
                <Button aria-label={`${owner} actions`} isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                </Button>
                <Dropdown.Popover placement="bottom end">
                    <Dropdown.Menu>
                        <Dropdown.Item
                            id="manage"
                            onAction={() =>
                                window.open(
                                    githubInstallationSettingsUrl(installation),
                                    '_blank',
                                    'noopener,noreferrer'
                                )
                            }
                            textValue="Manage access on GitHub"
                        >
                            <Label>Manage access on GitHub</Label>
                        </Dropdown.Item>
                        <Dropdown.Item
                            id="unlink"
                            onAction={() => actions.unlink(installation)}
                            textValue="Unlink"
                            variant="danger"
                        >
                            <Label>Unlink</Label>
                        </Dropdown.Item>
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            {section.issue === 'suspended' ? null : (
                <Tooltip delay={0}>
                    <Button
                        aria-label={`Add repository to ${owner}`}
                        isIconOnly
                        onPress={() => actions.addRepository(owner)}
                        size="sm"
                        variant="secondary"
                    >
                        <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                    </Button>
                    <Tooltip.Content>Add repository</Tooltip.Content>
                </Tooltip>
            )}
        </div>
    );
}

function InstallButton({ connectionId, serverId }: { connectionId: string; serverId: string }) {
    const install = useGithubStartInstall(serverId, connectionId);
    return (
        <Button
            isPending={install.isPending}
            onPress={() => void install.start()}
            size="sm"
            variant="secondary"
        >
            Install
        </Button>
    );
}
