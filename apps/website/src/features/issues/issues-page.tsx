import { EmptyState } from '@heroui-pro/react';
import { Alert02Icon, TaskDone01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { useIssueList } from '../../hooks/issues/use-issue-list.ts';
import { useMembers } from '../../hooks/servers/use-members.ts';
import { FilterChipRow } from '../page-header/filter-chip-row.tsx';
import { ViewTabs } from '../page-header/view-tabs.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { PageColumn } from '../shell/page-column.tsx';
import { IssueBoard } from './issue-board.tsx';
import { useIssueFilterFields } from './issue-filter-fields.ts';
import { ClearFiltersButton, useSetSearchParam } from './issue-filter-select.tsx';
import { IssueList } from './issue-list.tsx';
import {
    filterIssues,
    isFiltered,
    issueFilterNames,
    issueListInput,
    type IssuesPageFilters,
    issueViews,
    readIssuesPageFilters,
} from './issues-page-model.ts';

export { IssuesBandControls } from './issues-band-controls.tsx';

export function IssuesPage() {
    const { server } = useServerContext();
    const [params] = useSearchParams();
    const filters = readIssuesPageFilters(params);
    const viewerUserId = useMembers(server.id).data?.viewerUserId ?? null;
    const inTab = useTabId() !== null;
    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <PageColumn className="@container max-w-none gap-3 px-3 pt-3">
                {inTab ? null : <IssuesViewNav />}
                <IssueFilters view={filters.view} />
                {viewerUserId ? (
                    <IssuesBody
                        filters={filters}
                        serverId={server.id}
                        viewerUserId={viewerUserId}
                    />
                ) : null}
            </PageColumn>
        </div>
    );
}

function IssueFilters({ view }: { view: IssuesPageFilters['view'] }) {
    const { server } = useServerContext();
    return <FilterChipRow fields={useIssueFilterFields(server.id, view)} label="Issue" />;
}

export function IssuesViewNav() {
    const [params] = useSearchParams();
    const { view } = readIssuesPageFilters(params);
    const setParam = useSetSearchParam();
    return (
        <ViewTabs
            items={issueViews}
            label="Issues"
            onChange={(next) => setParam('view', next === 'for-you' ? null : next)}
            selected={view}
        />
    );
}

function IssuesBody({
    filters,
    serverId,
    viewerUserId,
}: {
    filters: IssuesPageFilters;
    serverId: string;
    viewerUserId: string;
}) {
    const list = useIssueList(serverId, issueListInput(filters, viewerUserId));
    const { label, priority, status } = filters;
    const issues = React.useMemo(
        () => (list.data ? filterIssues(list.data, { label, priority, status }) : null),
        [list.data, label, priority, status]
    );
    if (issues === null) {
        return list.error ? <IssuesEmpty filtered={false} unavailable /> : null;
    }
    if (filters.layout === 'board') {
        return <IssueBoard issues={issues} />;
    }
    return issues.length === 0 ? (
        <IssuesEmpty filtered={isFiltered(filters)} />
    ) : (
        <IssueList issues={issues} />
    );
}

function IssuesEmpty({
    filtered,
    unavailable = false,
}: {
    filtered: boolean;
    unavailable?: boolean;
}) {
    const title = unavailable
        ? 'Issues unavailable'
        : filtered
          ? 'No matching issues'
          : 'No issues here';
    return (
        <EmptyState>
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={unavailable ? Alert02Icon : TaskDone01Icon} />
                </EmptyState.Media>
                <EmptyState.Title>{title}</EmptyState.Title>
            </EmptyState.Header>
            {filtered && !unavailable ? (
                <EmptyState.Content>
                    <ClearFiltersButton names={issueFilterNames} variant="secondary" />
                </EmptyState.Content>
            ) : null}
        </EmptyState>
    );
}
