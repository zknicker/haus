import { Button, Dropdown, Header, Label } from '@heroui/react';
import {
    Add01Icon,
    KanbanIcon,
    LabelIcon,
    ListViewIcon,
    MoreHorizontalIcon,
    SlidersHorizontalIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { HeaderFilterMenu } from '../page-header/header-filter-menu.tsx';
import { HeaderMenuButton } from '../page-header/header-menu-button.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { TaskLabelsDialog } from '../tasks/details/task-labels-dialog.tsx';
import { useIssueFilterFields } from './issue-filter-fields.ts';
import { useSetSearchParam } from './issue-filter-select.tsx';
import { readIssuesPageFilters } from './issues-page-model.ts';
import { NewIssueDialog } from './new-issue-dialog.tsx';
import { useOpenIssue } from './use-open-issue.ts';

const layouts = [
    { icon: ListViewIcon, id: 'list', label: 'List' },
    { icon: KanbanIcon, id: 'board', label: 'Board' },
] as const;

export function IssuesBandControls() {
    const { server } = useServerContext();
    const [params] = useSearchParams();
    const filters = readIssuesPageFilters(params);
    const setParam = useSetSearchParam();
    const fields = useIssueFilterFields(server.id, filters.view);
    const openIssue = useOpenIssue();
    const [creating, setCreating] = React.useState(false);
    return (
        <>
            <TooltipGroup placement="bottom">
                <HeaderFilterMenu fields={fields} />
                <HeaderMenuButton icon={SlidersHorizontalIcon} label="Display">
                    <Dropdown.Menu aria-label="Display">
                        <Dropdown.Section
                            disallowEmptySelection
                            onSelectionChange={(keys) => {
                                const next = layouts.find(
                                    (entry) => keys !== 'all' && keys.has(entry.id)
                                );
                                setParam('layout', next?.id === 'board' ? 'board' : null);
                            }}
                            selectedKeys={new Set([filters.layout])}
                            selectionMode="single"
                        >
                            <Header>Layout</Header>
                            {layouts.map((entry) => (
                                <Dropdown.Item id={entry.id} key={entry.id} textValue={entry.label}>
                                    <Icon aria-hidden="true" icon={entry.icon} size={16} />
                                    <Label>{entry.label}</Label>
                                    <Dropdown.ItemIndicator />
                                </Dropdown.Item>
                            ))}
                        </Dropdown.Section>
                    </Dropdown.Menu>
                </HeaderMenuButton>
                <Button onPress={() => setCreating(true)} size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                    New issue
                </Button>
                {server.role === 'owner' || server.role === 'admin' ? <IssuesOptions /> : null}
            </TooltipGroup>
            <NewIssueDialog
                initialProjectId={filters.project}
                onClose={() => setCreating(false)}
                onCreated={(code) => {
                    setCreating(false);
                    openIssue({ code });
                }}
                open={creating}
                serverId={server.id}
            />
        </>
    );
}

function IssuesOptions() {
    const { server } = useServerContext();
    const [labelsOpen, setLabelsOpen] = React.useState(false);
    return (
        <>
            <Dropdown>
                <Button aria-label="Issues options" isIconOnly size="sm" variant="ghost">
                    <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                </Button>
                <Dropdown.Popover placement="bottom end">
                    <Dropdown.Menu aria-label="Issues options" onAction={() => setLabelsOpen(true)}>
                        <Dropdown.Item id="labels" textValue="Manage labels">
                            <Icon aria-hidden="true" icon={LabelIcon} size={16} />
                            <Label>Manage labels</Label>
                        </Dropdown.Item>
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            <TaskLabelsDialog onOpenChange={setLabelsOpen} open={labelsOpen} serverId={server.id} />
        </>
    );
}
