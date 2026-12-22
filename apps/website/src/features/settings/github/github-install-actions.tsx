import type { GithubInstallation, GithubInstallCandidate } from '@haus/api';
import { Button, Dropdown, Label, Tooltip } from '@heroui/react';
import { Add01Icon, Link01Icon, MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useGithubStartInstall } from '../../../hooks/github/use-github-start-install.ts';
import { githubInstallationSettingsUrl } from './github-installation-model.ts';
import type { GithubOrgSection } from './github-org-sections.ts';

export interface GithubOrgActions {
    addRepository: (owner: string) => void;
    link: (candidate: GithubInstallCandidate) => void;
    removeRepository: (repository: string) => void;
    unlink: (installation: GithubInstallation) => void;
}

export function GithubInstallButton({
    actions,
    connectionId,
    section: { install, owner },
    serverId,
}: {
    actions: GithubOrgActions;
    connectionId: string | null;
    section: GithubOrgSection;
    serverId: string;
}) {
    if (install.kind === 'not-installed') {
        return connectionId ? (
            <InstallButton connectionId={connectionId} serverId={serverId} />
        ) : null;
    }
    if (install.kind === 'installed' && install.issue === 'suspended') {
        return null;
    }
    return install.kind === 'linkable' ? (
        <IconAction
            icon={Link01Icon}
            label={`Link ${owner}`}
            onPress={() => actions.link(install.candidate)}
            tooltip={`Link ${owner}`}
        />
    ) : (
        <IconAction
            icon={Add01Icon}
            label={`Add repository to ${owner}`}
            onPress={() => actions.addRepository(owner)}
            tooltip="Add repository"
        />
    );
}

export function AddOrganizationButton({
    connectionId,
    serverId,
}: {
    connectionId: string;
    serverId: string;
}) {
    const install = useGithubStartInstall(serverId, connectionId);
    return (
        <IconAction
            icon={Add01Icon}
            isPending={install.isPending}
            label="Add organization"
            onPress={() => void install.start()}
            tooltip="Add organization"
        />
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

function IconAction({
    icon,
    isPending,
    label,
    onPress,
    tooltip,
}: {
    icon: typeof Add01Icon;
    isPending?: boolean;
    label: string;
    onPress: () => void;
    tooltip: string;
}) {
    return (
        <Tooltip delay={0}>
            <Button
                aria-label={label}
                isIconOnly
                isPending={isPending}
                onPress={onPress}
                size="sm"
                variant="secondary"
            >
                <Icon aria-hidden="true" icon={icon} size={16} />
            </Button>
            <Tooltip.Content>{tooltip}</Tooltip.Content>
        </Tooltip>
    );
}

export function GithubActionsMenu({
    children,
    isPending,
    label,
}: {
    children: ReactNode;
    isPending?: boolean;
    label: string;
}) {
    return (
        <Dropdown>
            <Button aria-label={label} isIconOnly isPending={isPending} size="sm" variant="ghost">
                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
            </Button>
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu>{children}</Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

export function GithubInstallationMenuItems({
    installation,
    onUnlink,
}: {
    installation: GithubInstallation;
    onUnlink: (installation: GithubInstallation) => void;
}) {
    return (
        <>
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
                onAction={() => onUnlink(installation)}
                textValue="Unlink"
                variant="danger"
            >
                <Label>Unlink</Label>
            </Dropdown.Item>
        </>
    );
}
