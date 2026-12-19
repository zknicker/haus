import type { IssueListItem, IssueState } from '@haus/api';
import { Kanban } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { type DropItem, isTextDropItem, useDragAndDrop } from 'react-aria-components';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useServerContext } from '../servers/server-context.ts';
import {
    type IssueMove,
    type IssueMoves,
    settleMove,
    startMove,
    withMoves,
} from './issue-board-moves.ts';
import { useInspectIssue } from './issue-drawer.tsx';
import {
    IssueAssigneeMark,
    IssueDueDate,
    IssueLabelChips,
    IssueSubProgress,
} from './issue-facts.tsx';
import { IssuePriorityMark, IssueStateDisc } from './issue-glyphs.tsx';
import { IssueProgress, LinkedTaskCount } from './issue-progress.tsx';
import { issueStateLabels } from './issue-state.ts';
import { IssueWaitLabel } from './issue-wait-label.tsx';
import {
    issueBoardColumns,
    type IssuesPageFilters,
    type IssueStateGroup,
} from './issues-page-model.ts';
import { NewIssueDialog } from './new-issue-dialog.tsx';
import { useIssuePatch } from './use-issue-patch.ts';

const issueDragType = 'application/x-haus-issue-id';

export function IssueBoard({
    closed,
    issues,
}: {
    closed: IssuesPageFilters['closed'];
    issues: readonly IssueListItem[];
}) {
    const patch = useIssuePatch();
    const [moving, setMoving] = React.useState<IssueMoves>(() => new Map());
    const shown = React.useMemo(() => withMoves(issues, moving), [issues, moving]);
    const move = (issueId: string, state: IssueState) => {
        const issue = issues.find((candidate) => candidate.id === issueId);
        if (!issue || (moving.get(issueId)?.state ?? issue.state.id) === state) {
            return;
        }
        const entry: IssueMove = { state };
        setMoving((current) => startMove(current, issueId, entry));
        patch(
            issue,
            { state },
            {
                onSettled: () => setMoving((current) => settleMove(current, issueId, entry)),
            }
        );
    };
    return (
        <Kanban className="issue-board" size="sm">
            {issueBoardColumns(shown, closed).map((column) => (
                <IssueBoardColumn column={column} key={column.state} onMove={move} />
            ))}
        </Kanban>
    );
}

function IssueBoardColumn({
    column,
    onMove,
}: {
    column: IssueStateGroup;
    onMove: (issueId: string, state: IssueState) => void;
}) {
    const openIssue = useInspectIssue();
    const label = issueStateLabels[column.state];
    const target = column.state;
    const drop = async (items: readonly DropItem[]) => {
        if (target === 'waiting') {
            return;
        }
        for (const id of await droppedIssueIds(items)) {
            onMove(id, target);
        }
    };
    const { dragAndDropHooks } = useDragAndDrop({
        acceptedDragTypes: [issueDragType],
        getDropOperation: () => 'move',
        getItems: (keys) => [...keys].map((key) => ({ [issueDragType]: String(key) })),
        onInsert: (event) => drop(event.items),
        onRootDrop: (event) => drop(event.items),
    });
    return (
        <Kanban.Column>
            <Kanban.ColumnHeader>
                <Kanban.ColumnIndicator>
                    <span className="inline-flex h-(--button-height-sm) items-center">
                        <IssueStateDisc state={column.state} />
                    </span>
                </Kanban.ColumnIndicator>
                <Kanban.ColumnTitle>{label}</Kanban.ColumnTitle>
                <Kanban.ColumnCount>{column.issues.length}</Kanban.ColumnCount>
                {target !== 'waiting' && (
                    <Kanban.ColumnActions>
                        <AddToColumn state={target} />
                    </Kanban.ColumnActions>
                )}
            </Kanban.ColumnHeader>
            <Kanban.ColumnBody>
                <Kanban.CardList
                    aria-label={`${label} issues`}
                    dragAndDropHooks={target === 'waiting' ? undefined : dragAndDropHooks}
                    items={column.issues}
                    onAction={(key) => {
                        const issue = column.issues.find((candidate) => candidate.id === key);
                        if (issue) {
                            openIssue(issue);
                        }
                    }}
                    renderEmptyState={() => <span className="text-muted text-sm">No issues</span>}
                >
                    {(issue) => <IssueCard issue={issue} />}
                </Kanban.CardList>
            </Kanban.ColumnBody>
        </Kanban.Column>
    );
}

function AddToColumn({ state }: { state: IssueState }) {
    const [open, setOpen] = React.useState(false);
    const [params] = useSearchParams();
    const { server } = useServerContext();
    const inspect = useInspectIssue();
    return (
        <>
            <Button
                isIconOnly
                aria-label={'New issue in ' + issueStateLabels[state]}
                variant="ghost"
                size="sm"
                onPress={() => setOpen(true)}
            >
                <Icon icon={Add01Icon} aria-hidden size={16} />
            </Button>
            {open ? (
                <NewIssueDialog
                    initialProjectId={params.get('project')}
                    initialState={state}
                    open
                    serverId={server.id}
                    onClose={() => setOpen(false)}
                    onCreated={(code) => {
                        setOpen(false);
                        inspect({ code });
                    }}
                />
            ) : null}
        </>
    );
}

function IssueCard({ issue }: { issue: IssueListItem }) {
    return (
        <Kanban.Card id={issue.id} textValue={`${issue.code} ${issue.title}`}>
            {!issue.waiting && <Kanban.DragHandle aria-label={`Move ${issue.code}`} />}
            <span className="flex items-center justify-between gap-2">
                <span className="text-muted flex items-center gap-1.5 text-xs tabular-nums">
                    {issue.code}
                    {issue.taskIds.length > 0 ? (
                        <>
                            <span aria-hidden="true">·</span>
                            <LinkedTaskCount count={issue.taskIds.length} />
                        </>
                    ) : null}
                </span>
                <IssueAssigneeMark assignee={issue.assignee} />
            </span>
            <span className="text-sm leading-snug font-medium">{issue.title}</span>
            {issue.waiting && <IssueWaitLabel wait={issue.waiting} />}
            <IssueProgress issue={issue} />
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden">
                {issue.priority === 'normal' ? null : (
                    <IssuePriorityMark priority={issue.priority} />
                )}
                <IssueSubProgress issue={issue} />
                <IssueDueDate issue={issue} />
                <IssueLabelChips labelIds={issue.labelIds} />
            </span>
        </Kanban.Card>
    );
}

async function droppedIssueIds(items: readonly DropItem[]) {
    const texts = items.filter(isTextDropItem).filter((item) => item.types.has(issueDragType));
    return await Promise.all(texts.map((item) => item.getText(issueDragType)));
}
