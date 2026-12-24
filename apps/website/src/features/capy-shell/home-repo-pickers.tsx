import { InlineSelect } from '@heroui-pro/react';
import { Label, ListBox, Separator } from '@heroui/react';
import { Add01Icon, GitBranchIcon, SourceCodeSquareIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { PickerSearch } from '../../components/ui/picker-search.tsx';
import { useRepoBranches } from '../../hooks/repos/use-repo-branches.ts';
import { useRepos } from '../../hooks/repos/use-repos.ts';
import { useServerContext } from '../servers/server-context.ts';
import { serverSettingsSectionRoute } from '../servers/server-routes.ts';
import type { HomeRepoChoice } from './home-repo-memory.ts';

const noRepo = 'no-repo';
const addRepository = 'add-repository';

export function HomeRepoPickers({
    choice,
    onChange,
    serverId,
}: {
    choice: HomeRepoChoice;
    onChange: (choice: HomeRepoChoice) => void;
    serverId: string;
}) {
    const list = useRepos(serverId).data;
    const { server } = useServerContext();
    const navigate = useNavigate();
    return (
        <div className="home-composer__repo flex items-center gap-2">
            <InlineSelect
                aria-label="Repository"
                onChange={(next) => {
                    if (next === addRepository) {
                        navigate(serverSettingsSectionRoute(server.slug, 'github'));
                        return;
                    }
                    const repo = next === null || next === noRepo ? null : String(next);
                    if (repo !== choice.repo) {
                        onChange({ ref: null, repo });
                    }
                }}
                value={choice.repo ?? noRepo}
            >
                <InlineSelect.Trigger className="gap-1.5">
                    <Icon
                        aria-hidden="true"
                        className="text-muted"
                        icon={SourceCodeSquareIcon}
                        size={15}
                    />
                    <InlineSelect.Value>
                        {() => repoLabel(choice.repo, list?.repos ?? []) ?? 'No repo'}
                    </InlineSelect.Value>
                    <InlineSelect.Indicator />
                </InlineSelect.Trigger>
                <InlineSelect.Popover className="w-80" placement="bottom start">
                    <PickerSearch label="Search repositories" pinned={addRepository}>
                        <ListBox>
                            <ListBox.Section>
                                <ListBox.Item id={noRepo} textValue="No repo">
                                    <Label>No repo</Label>
                                    <ListBox.ItemIndicator />
                                </ListBox.Item>
                                {list?.repos.map(({ repository }) => (
                                    <ListBox.Item
                                        id={repository}
                                        key={repository}
                                        textValue={repository}
                                    >
                                        <Label className="truncate" title={repository}>
                                            {repository}
                                        </Label>
                                        <ListBox.ItemIndicator />
                                    </ListBox.Item>
                                ))}
                            </ListBox.Section>
                            {list?.canManage ? (
                                <>
                                    <Separator />
                                    <ListBox.Section>
                                        <ListBox.Item id={addRepository} textValue="Add repository">
                                            <Icon
                                                aria-hidden="true"
                                                className="text-muted"
                                                icon={Add01Icon}
                                                size={16}
                                            />
                                            <Label>Add repository</Label>
                                        </ListBox.Item>
                                    </ListBox.Section>
                                </>
                            ) : null}
                        </ListBox>
                    </PickerSearch>
                </InlineSelect.Popover>
            </InlineSelect>
            {choice.repo ? (
                <HomeBranchPicker
                    onChange={(ref) => onChange({ ...choice, ref })}
                    repo={choice.repo}
                    selected={choice.ref}
                    serverId={serverId}
                />
            ) : null}
        </div>
    );
}

export function repoLabel(repo: string | null, repos: readonly { repository: string }[]) {
    const name = repo?.split('/').at(-1);
    const shared = repos.filter(({ repository }) => repository.endsWith(`/${name}`)).length > 1;
    return shared ? repo : name;
}

function HomeBranchPicker({
    onChange,
    repo,
    selected,
    serverId,
}: {
    onChange: (ref: string | null) => void;
    repo: string;
    selected: string | null;
    serverId: string;
}) {
    const read = useRepoBranches(serverId, repo).data;
    const ready = read?.status === 'ready' ? read : null;
    const branches = ready ? [ready.defaultBranch, ...ready.branches] : [];
    const shown = selected ?? ready?.defaultBranch ?? 'Default branch';
    return (
        <InlineSelect
            aria-label="Base branch"
            isDisabled={!ready}
            onChange={(next) => {
                if (next !== null) {
                    onChange(String(next) === ready?.defaultBranch ? null : String(next));
                }
            }}
            value={selected ?? ready?.defaultBranch ?? null}
        >
            <InlineSelect.Trigger className="gap-1.5">
                <Icon aria-hidden="true" className="text-muted" icon={GitBranchIcon} size={15} />
                <InlineSelect.Value>{() => shown}</InlineSelect.Value>
                <InlineSelect.Indicator />
            </InlineSelect.Trigger>
            <InlineSelect.Popover className="max-h-80 w-64" placement="bottom start">
                <PickerSearch label="Search branches">
                    <ListBox>
                        {branches.map((branch) => (
                            <ListBox.Item id={branch} key={branch} textValue={branch}>
                                <Label>{branch}</Label>
                                <ListBox.ItemIndicator />
                            </ListBox.Item>
                        ))}
                    </ListBox>
                </PickerSearch>
            </InlineSelect.Popover>
        </InlineSelect>
    );
}
