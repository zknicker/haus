import { Button, Description, Dropdown, Label, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { useGithubBindInstallation } from '../../../hooks/github/use-github-bind-installation.ts';
import { useGithubInstallCandidates } from '../../../hooks/github/use-github-install-candidates.ts';
import { useGithubStartInstall } from '../../../hooks/github/use-github-start-install.ts';
import { githubCandidateDescription } from './github-installation-model.ts';

export function GithubAddOrganization({
    connectionId,
    serverId,
}: {
    connectionId: string;
    serverId: string;
}) {
    const candidates = useGithubInstallCandidates(serverId, connectionId, true).data ?? [];
    const startInstall = useGithubStartInstall(serverId, connectionId);
    const bind = useGithubBindInstallation(serverId, connectionId);

    if (candidates.length === 0) {
        return (
            <Tooltip delay={0}>
                <Button
                    aria-label="Add organization"
                    isIconOnly
                    isPending={startInstall.isPending}
                    onPress={() => void startInstall.start()}
                    size="sm"
                    variant="secondary"
                >
                    <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                </Button>
                <Tooltip.Content>Add organization</Tooltip.Content>
            </Tooltip>
        );
    }

    return (
        <Dropdown>
            <Tooltip delay={0}>
                <Button
                    aria-label="Add organization"
                    isIconOnly
                    isPending={startInstall.isPending || bind.isPending}
                    size="sm"
                    variant="secondary"
                >
                    <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                </Button>
                <Tooltip.Content>Add organization</Tooltip.Content>
            </Tooltip>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu>
                    {candidates.map((candidate) => (
                        <Dropdown.Item
                            id={`candidate-${candidate.githubInstallationId}`}
                            key={candidate.githubInstallationId}
                            onAction={() => bind.bind(candidate.githubInstallationId)}
                            textValue={`Link ${candidate.account.login}`}
                        >
                            <Label>Link {candidate.account.login}</Label>
                            <Description>{githubCandidateDescription(candidate)}</Description>
                        </Dropdown.Item>
                    ))}
                    <Dropdown.Item
                        id="install"
                        onAction={() => void startInstall.start()}
                        textValue="Install on another account"
                    >
                        <Label>Install on another account</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
