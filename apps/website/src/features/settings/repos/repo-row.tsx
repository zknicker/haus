import { ItemCard } from '@heroui-pro/react';
import { Button, Tooltip } from '@heroui/react';
import { Delete02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import type { GithubOrgRepo } from '../github/github-org-sections.ts';
import { SettingsStatusChip, SettingsStatusTitle } from '../layout/settings-row-title.tsx';

export function RepoRow({
    canManage,
    onRemove,
    repo,
}: {
    canManage: boolean;
    onRemove: () => void;
    repo: GithubOrgRepo;
}) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <SettingsStatusTitle
                    status={
                        repo.noAccess ? (
                            <SettingsStatusChip color="warning">No access</SettingsStatusChip>
                        ) : null
                    }
                >
                    {repo.name}
                </SettingsStatusTitle>
            </ItemCard.Content>
            {canManage ? (
                <ItemCard.Action>
                    <Tooltip delay={0}>
                        <Button
                            aria-label={`Remove ${repo.repository} from Haus`}
                            isIconOnly
                            onPress={onRemove}
                            size="sm"
                            variant="ghost"
                        >
                            <Icon aria-hidden="true" icon={Delete02Icon} size={16} />
                        </Button>
                        <Tooltip.Content>Remove from Haus</Tooltip.Content>
                    </Tooltip>
                </ItemCard.Action>
            ) : null}
        </ItemCard>
    );
}
