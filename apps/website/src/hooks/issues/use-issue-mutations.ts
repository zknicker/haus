import type { Issue, IssueComment, IssueDetail, IssuePatch } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type InstantWriteFailure,
    savedOrThrow,
    useInstantWrite,
} from '../../lib/instant-write.ts';
import {
    commentShown,
    issueDetailShown,
    type IssueVersion,
    patchedIssueShown,
    savedIssueShown,
} from './issue-cache.ts';

export function useUpdateIssue(failure: InstantWriteFailure) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(failure);
    return (issue: IssueVersion, patch: IssuePatch) =>
        write({
            field: Object.keys(patch).join(),
            record: `issue:${issue.id}`,
            send: (expectedVersion) =>
                client.issue.update.mutate({
                    expectedVersion,
                    issueId: issue.id,
                    patch,
                    serverId: issue.serverId,
                }),
            saved: (answer) => savedIssueShown(answer.issue),
            shows: patchedIssueShown(issue, patch),
            version: { expected: issue.version, of: (answer) => answer.issue.version },
        });
}

export function useCreateIssue() {
    return hausTrpc.issue.create.useMutation();
}

export function useCommentIssue({ id: issueId, serverId }: Issue, viewerUserId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');
    const comment = (body: string) => {
        const pending: IssueComment = {
            author: { kind: 'user', userId: viewerUserId },
            body,
            createdAt: new Date().toISOString(),
            editedAt: null,
            id: `pending:${crypto.randomUUID()}`,
            issueId,
            parentCommentId: null,
            replyToCommentId: null,
        };
        return savedOrThrow(
            write({
                field: pending.id,
                record: `issueComments:${issueId}`,
                send: () => client.issue.comment.mutate({ body, issueId, serverId }),
                saved: (answer) => [commentShown(serverId, answer.comment)],
                shows: [commentShown(serverId, pending)],
            })
        );
    };
    return { comment, error };
}

export function useSetIssueSubscription(failure: InstantWriteFailure) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(failure);
    return ({ issue: { id: issueId, serverId } }: IssueDetail, subscribed: boolean) =>
        write({
            field: 'subscribed',
            record: `issueSubscription:${issueId}`,
            send: () => client.issue.setSubscription.mutate({ issueId, serverId, subscribed }),
            shows: [issueDetailShown(serverId, issueId, (detail) => ({ ...detail, subscribed }))],
        });
}
