import { Button, Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    ArrowDown01Icon,
    AtIcon,
    EyeIcon,
    KanbanIcon,
    LabelIcon,
    ListViewIcon,
    Notification02Icon,
    PencilEdit02Icon,
    Task01Icon,
    UserCheck01Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { HeaderAddButton } from '../page-header/header-add-button.tsx';
import { HeaderFilterMenu } from '../page-header/header-filter-menu.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { TaskLabelsDialog } from '../tasks/details/task-labels-dialog.tsx';
import { useInspectIssue } from './issue-drawer.tsx';
import { useIssueFilterFields } from './issue-filter-fields.ts';
import { useSetSearchParam } from './issue-filter-select.tsx';
import { type IssuesPageFilters, issueViews, readIssuesPageFilters } from './issues-page-model.ts';
import { NewIssueDialog } from './new-issue-dialog.tsx';

export function IssuesBandControls() {
    const { server } = useServerContext();
    const [params] = useSearchParams();
    const filters = readIssuesPageFilters(params);

    const fields = useIssueFilterFields(server.id, filters.view);
    const openIssue = useInspectIssue();
    const [creating, setCreating] = React.useState(false);
    return (
        <>
            <IssueViewMenu closed={filters.closed} layout={filters.layout} view={filters.view} />
            <TooltipGroup placement="bottom">
                <HeaderFilterMenu fields={fields} />
                <HeaderAddButton
                    label="New issue"
                    onPress={() => setCreating(true)}
                    variant="primary"
                />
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

const viewIcons = {
    all: Task01Icon,
    assigned: UserCheck01Icon,
    created: PencilEdit02Icon,
    'for-you': Notification02Icon,
    mentioned: AtIcon,
};

const layouts = {
    board: { icon: KanbanIcon, label: 'Board' },
    list: { icon: ListViewIcon, label: 'List' },
};

function IssueViewMenu({
    closed,
    layout,
    view,
}: Pick<IssuesPageFilters, 'closed' | 'layout' | 'view'>) {
    const { server } = useServerContext();
    const setParam = useSetSearchParam();
    const [labelsOpen, setLabelsOpen] = React.useState(false);
    const canManage = server.role === 'owner' || server.role === 'admin';
    const scope = issueViews.find((entry) => entry.id === view) ?? issueViews[0];
    const active = layouts[layout];
    return (
        <>
            <Dropdown>
                <Button
                    aria-label={`Issue view: ${scope.label}, ${active.label}`}
                    size="sm"
                    variant="ghost"
                >
                    <Icon aria-hidden="true" icon={active.icon} size={16} />
                    {scope.label}
                    <Icon
                        aria-hidden="true"
                        data-slot="toolbar-indicator"
                        icon={ArrowDown01Icon}
                        size={14}
                    />
                </Button>
                <Dropdown.Popover placement="bottom end">
                    <Dropdown.Menu aria-label="Issue view">
                        <Dropdown.Section
                            disallowEmptySelection
                            onSelectionChange={(keys) => {
                                const next = issueViews.find(
                                    (entry) => keys !== 'all' && keys.has(entry.id)
                                );
                                if (next) {
                                    setParam('view', next.id === 'all' ? null : next.id);
                                }
                            }}
                            selectedKeys={new Set([view])}
                            selectionMode="single"
                        >
                            <Header>Issues</Header>
                            {issueViews.map(({ id, label }) => (
                                <Dropdown.Item id={id} key={id} textValue={label}>
                                    <Icon icon={viewIcons[id]} size={16} />
                                    <Label>{label}</Label>
                                    <Dropdown.ItemIndicator />
                                </Dropdown.Item>
                            ))}
                        </Dropdown.Section>
                        <Separator />
                        <Dropdown.Section
                            disallowEmptySelection
                            onSelectionChange={(keys) => {
                                if (keys !== 'all') {
                                    setParam('layout', keys.has('list') ? 'list' : null);
                                }
                            }}
                            selectedKeys={new Set([layout])}
                            selectionMode="single"
                        >
                            <Header>Display</Header>
                            {Object.entries(layouts).map(([id, { icon, label }]) => (
                                <Dropdown.Item id={id} key={id} textValue={label}>
                                    <Icon icon={icon} size={16} />
                                    <Label>{label}</Label>
                                    <Dropdown.ItemIndicator />
                                </Dropdown.Item>
                            ))}
                        </Dropdown.Section>
                        <Dropdown.Section
                            aria-label="Visibility"
                            onSelectionChange={(keys) =>
                                setParam(
                                    'closed',
                                    keys === 'all' || keys.has('closed') ? 'show' : 'hide'
                                )
                            }
                            selectedKeys={closed === 'show' ? ['closed'] : []}
                            selectionMode="multiple"
                        >
                            <Dropdown.Item id="closed" textValue="Show completed">
                                <Icon icon={EyeIcon} size={16} />
                                <Label>Show completed</Label>
                                <Dropdown.ItemIndicator />
                            </Dropdown.Item>
                        </Dropdown.Section>
                        {canManage ? (
                            <>
                                <Separator />
                                <Dropdown.Item
                                    id="labels"
                                    onAction={() => setLabelsOpen(true)}
                                    textValue="Manage labels…"
                                >
                                    <Icon icon={LabelIcon} size={16} />
                                    <Label>Manage labels…</Label>
                                </Dropdown.Item>
                            </>
                        ) : null}
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            {canManage ? (
                <TaskLabelsDialog
                    onOpenChange={setLabelsOpen}
                    open={labelsOpen}
                    serverId={server.id}
                />
            ) : null}
        </>
    );
}
