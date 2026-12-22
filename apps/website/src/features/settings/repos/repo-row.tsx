import { ItemCard } from '@heroui-pro/react';
import { Delete02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { IconAction } from '../../../components/ui/icon-action.tsx';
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
                    <IconAction
                        icon={Delete02Icon}
                        label="Remove from Haus"
                        onPress={onRemove}
                        spokenLabel={`Remove ${repo.repository} from Haus`}
                    />
                </ItemCard.Action>
            ) : null}
        </ItemCard>
    );
}
