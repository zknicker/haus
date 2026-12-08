import { InlineSelect } from '@heroui-pro/react';
import { Label, ListBox } from '@heroui/react';
import { GitBranchIcon, SourceCodeSquareIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { useRepoBranches } from '../../hooks/repos/use-repo-branches.ts';
import { useRepos } from '../../hooks/repos/use-repos.ts';

const noRepo = 'no-repo';

export interface HomeRepoChoice {
    ref: string | null;
    repo: string | null;
}

export function HomeRepoPickers({
    choice,
    onChange,
    serverId,
}: {
    choice: HomeRepoChoice;
    onChange: (choice: HomeRepoChoice) => void;
    serverId: string;
}) {
    const repos = (useRepos(serverId).data?.repos ?? []).map((entry) => entry.repository);
    return (
        <>
            <InlineSelect
                aria-label="Repository"
                onChange={(next) => {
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
                    <InlineSelect.Value>{() => choice.repo ?? 'No repo'}</InlineSelect.Value>
                    <InlineSelect.Indicator />
                </InlineSelect.Trigger>
                <InlineSelect.Popover className="w-64" placement="bottom start">
                    <ListBox>
                        <ListBox.Item id={noRepo} textValue="No repo">
                            <Label>No repo</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                        {repos.map((repo) => (
                            <ListBox.Item id={repo} key={repo} textValue={repo}>
                                <Label>{repo}</Label>
                                <ListBox.ItemIndicator />
                            </ListBox.Item>
                        ))}
                    </ListBox>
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
        </>
    );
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
                <ListBox>
                    {branches.map((branch) => (
                        <ListBox.Item id={branch} key={branch} textValue={branch}>
                            <Label>{branch}</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                </ListBox>
            </InlineSelect.Popover>
        </InlineSelect>
    );
}
