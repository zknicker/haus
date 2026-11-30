import type { RepoListEntry } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { GithubIcon } from '@hugeicons-pro/core-solid-rounded';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { SettingsStatusChip, SettingsStatusTitle } from '../layout/settings-row-title.tsx';
import { repoRowProblem, repoWhereItLives } from './repo-row-model.ts';

export function RepoRow({
    canManage,
    onRemove,
    repo,
}: {
    canManage: boolean;
    onRemove: () => void;
    repo: RepoListEntry;
}) {
    const problem = repoRowProblem(repo);
    return (
        <ItemCard>
            <ItemCard.Icon>
                <Icon aria-hidden="true" icon={GithubIcon} size={16} />
            </ItemCard.Icon>
            <ItemCard.Content>
                <SettingsStatusTitle
                    status={
                        problem ? (
                            <SettingsStatusChip color="warning">{problem.label}</SettingsStatusChip>
                        ) : null
                    }
                >
                    {repo.repository}
                </SettingsStatusTitle>
                <ItemCard.Description>{repoWhereItLives(repo)}</ItemCard.Description>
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
