import type { IssueListItem } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import { Disclosure } from '@heroui/react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { usePreloadIssue } from '../../hooks/issues/use-preload-issue.ts';
import { useCollapsed } from '../../hooks/shell/use-collapsed.ts';
import { useKeyColumnWidth } from '../../hooks/use-key-column-width.ts';
import { taskAge } from '../tasks/tasks-page-model.ts';
import { useInspectIssue } from './issue-drawer.tsx';
import {
    IssueAssigneeMark,
    IssueDueDate,
    IssueLabelChips,
    IssueSubProgress,
} from './issue-facts.tsx';
import { IssuePriorityMark, IssueStateDisc, IssueStateMark } from './issue-glyphs.tsx';
import { IssueMenu } from './issue-menu.tsx';
import { IssueProgress, LinkedTaskCount } from './issue-progress.tsx';
import { issueStateLabels } from './issue-state.ts';
import { IssueWaitLabel } from './issue-wait-label.tsx';
import { issueLane, groupIssuesByState, type IssueStateGroup } from './issues-page-model.ts';

export function IssueList({ issues }: { issues: readonly IssueListItem[] }) {
    const now = useRelativeNow(60_000);
    const listRef = useKeyColumnWidth<HTMLDivElement>();
    return (
        <div className="issue-list" ref={listRef}>
            {groupIssuesByState(issues).map((group) => (
                <IssueStateSection group={group} key={group.state} now={now} />
            ))}
        </div>
    );
}

function IssueStateSection({ group, now }: { group: IssueStateGroup; now: number }) {
    const [collapsed, toggle] = useCollapsed(`haus.work.issues-collapsed.${group.state}`);
    const openIssue = useInspectIssue();
    const label = issueStateLabels[group.state];
    return (
        <Disclosure className="issue-list__group" isExpanded={!collapsed} onExpandedChange={toggle}>
            <Disclosure.Heading>
                <Disclosure.Trigger>
                    <IssueStateDisc state={group.state} />
                    {label}
                    <span className="task-list__group-count">{group.issues.length}</span>
                    <Disclosure.Indicator />
                </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content>
                <ListView
                    aria-label={`${label} issues`}
                    className="task-list"
                    onAction={(key) => {
                        const issue = group.issues.find((candidate) => candidate.id === key);
                        if (issue) {
                            openIssue(issue);
                        }
                    }}
                    variant="secondary"
                >
                    {group.issues.map((issue) => (
                        <IssueRow issue={issue} key={issue.id} now={now} />
                    ))}
                </ListView>
            </Disclosure.Content>
        </Disclosure>
    );
}

function IssueRow({ issue, now }: { issue: IssueListItem; now: number }) {
    const preload = usePreloadIssue(issue.serverId, issue.code);
    return (
        <ListView.Item
            id={issue.id}
            onHoverStart={preload}
            textValue={`${issue.code} ${issue.title}`}
        >
            <ListView.ItemContent>
                <IssueStateMark state={issueLane(issue)} />
                <span className="task-list__key">{issue.code}</span>
                <ListView.Title className="min-w-0">{issue.title}</ListView.Title>
                <IssueProgress issue={issue} />
                <IssueSubProgress issue={issue} />
                <span className="task-list__labels">
                    <IssueLabelChips labelIds={issue.labelIds} />
                </span>
            </ListView.ItemContent>
            <ListView.ItemAction>
                <span className="task-list__facts">
                    {issue.waiting && <IssueWaitLabel wait={issue.waiting} compact />}
                    <LinkedTaskCount count={issue.taskIds.length} />
                    <IssueDueDate issue={issue} />
                    <IssuePriorityMark priority={issue.priority} />
                    <IssueAssigneeMark assignee={issue.assignee} />
                    <span
                        className="task-list__age"
                        title={`Created ${createdFormat.format(new Date(issue.createdAt))}`}
                    >
                        {taskAge(issue, now)}
                    </span>
                    <span className="task-list__menu">
                        <IssueMenu issue={issue} />
                    </span>
                </span>
            </ListView.ItemAction>
        </ListView.Item>
    );
}

const createdFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
});
