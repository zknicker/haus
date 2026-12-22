import type { PullRequestComment, PullRequestPage } from '@haus/api';
import { Card } from '@heroui/react';
import { RelativeTime } from '../../components/time/relative-time.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { IssueSection } from '../issues/issue-sections.tsx';
import { MissingPartNote } from './missing-part-note.tsx';
import { commentMessage, commentPlace } from './pull-request-model.ts';
import { PullRequestProse } from './pull-request-prose.tsx';
import { QuietGroup } from './quiet-group.tsx';
import { type OwningTask, SendToTaskButton } from './send-to-task-button.tsx';

const verdicts = {
    approved: 'approved',
    'changes-requested': 'asked for changes',
    comment: null,
    line: null,
} as const;

export function PullRequestComments({
    comments,
    commentsTruncated,
    isMissing,
    task,
}: Pick<PullRequestPage, 'comments' | 'commentsTruncated'> & {
    isMissing: boolean;
    task: OwningTask | null;
}) {
    if (comments.length === 0 && !isMissing) {
        return null;
    }
    const open = comments.filter((comment) => !comment.resolved);
    const resolved = comments.filter((comment) => comment.resolved);
    return (
        <IssueSection title="Comments">
            {isMissing ? <MissingPartNote /> : null}
            {commentsTruncated ? (
                <p className="text-muted text-sm">
                    Only the newest {comments.length} comments are listed here.
                </p>
            ) : null}
            {open.length > 0 ? <CommentList comments={open} task={task} /> : null}
            {resolved.length > 0 ? (
                <QuietGroup label={`${resolved.length} resolved`}>
                    <CommentList comments={resolved} task={null} />
                </QuietGroup>
            ) : null}
        </IssueSection>
    );
}

function CommentList({
    comments,
    task,
}: {
    comments: readonly PullRequestComment[];
    task: OwningTask | null;
}) {
    return (
        <ol className="issue-activity">
            {comments.map((comment) =>
                comment.bodyHtml ? (
                    <CommentEntry comment={comment} key={comment.id} task={task} />
                ) : (
                    <VerdictEntry comment={comment} key={comment.id} />
                )
            )}
        </ol>
    );
}

function VerdictEntry({ comment }: { comment: PullRequestComment }) {
    return (
        <li className="issue-activity__event">
            <span>
                <span className="text-foreground font-medium">{authorName(comment)}</span>{' '}
                {verdicts[comment.kind] ?? 'commented'}
            </span>
            <span className="issue-activity__time">
                <RelativeTime value={comment.createdAt} />
            </span>
        </li>
    );
}

function CommentEntry({ comment, task }: { comment: PullRequestComment; task: OwningTask | null }) {
    const place = commentPlace(comment);
    const verdict = verdicts[comment.kind];
    return (
        <li className="issue-activity__comment">
            <EntityAvatar
                name={authorName(comment)}
                size={28}
                src={comment.author?.avatarUrl ?? null}
            />
            <Card className="min-w-0 flex-1">
                <Card.Header>
                    <div className="issue-activity__byline">
                        <span className="text-foreground font-medium">{authorName(comment)}</span>
                        {verdict ? <span className="text-muted text-sm">{verdict}</span> : null}
                        <span className="issue-activity__time">
                            <RelativeTime value={comment.createdAt} />
                        </span>
                    </div>
                    {place ? (
                        <p className="text-muted font-mono text-xs break-all">{place}</p>
                    ) : null}
                </Card.Header>
                <Card.Content>
                    <PullRequestProse html={comment.bodyHtml} />
                </Card.Content>
                {task && comment.kind !== 'approved' ? (
                    <Card.Footer>
                        <SendToTaskButton message={commentMessage(comment)} task={task} />
                    </Card.Footer>
                ) : null}
            </Card>
        </li>
    );
}

function authorName(comment: Pick<PullRequestComment, 'author'>) {
    return comment.author?.login ?? 'Someone';
}
