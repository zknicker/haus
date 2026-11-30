import { ItemCard } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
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
                    <Dropdown>
                        <Button
                            aria-label={`${repo.repository} actions`}
                            isIconOnly
                            size="sm"
                            variant="ghost"
                        >
                            <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                        </Button>
                        <Dropdown.Popover placement="bottom end">
                            <Dropdown.Menu>
                                <Dropdown.Item
                                    id="remove"
                                    onAction={onRemove}
                                    textValue="Remove from Haus"
                                    variant="danger"
                                >
                                    <Label>Remove from Haus</Label>
                                </Dropdown.Item>
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown>
                </ItemCard.Action>
            ) : null}
        </ItemCard>
    );
}
