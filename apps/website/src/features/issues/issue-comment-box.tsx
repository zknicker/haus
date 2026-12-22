import { ISSUE_COMMENT_MAX_CHARS, type Issue } from '@haus/api';
import { Button, Form, TextArea, TextField } from '@heroui/react';
import * as React from 'react';
import { readFieldDraft } from '../../hooks/field-drafts.ts';
import { useCommentIssue } from '../../hooks/issues/use-issue-mutations.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { useServerContext } from '../servers/server-context.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function IssueCommentBox({ commentCount, issue }: { commentCount: number; issue: Issue }) {
    const { server } = useServerContext();
    const { comment, error } = useCommentIssue(issue, server.viewerUserId);
    const draftKey = `issue:${issue.id}:comment`;
    const { change, revert, value: body } = useFieldDraft(draftKey, '');
    const box = React.useRef<HTMLFormElement>(null);
    const writing = React.useRef<HTMLTextAreaElement>(null);
    const countWhenSent = React.useRef(Number.POSITIVE_INFINITY);
    const sent = body.trim();

    React.useLayoutEffect(() => {
        if (commentCount > countWhenSent.current) {
            countWhenSent.current = Number.POSITIVE_INFINITY;
            box.current?.scrollIntoView({ block: 'nearest' });
        }
    }, [commentCount]);

    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!sent) {
            return;
        }
        revert();
        writing.current?.focus();
        countWhenSent.current = commentCount;
        comment(sent).catch(() => {
            const later = readFieldDraft(draftKey)?.text;
            change(later ? `${sent}\n\n${later}` : sent);
        });
    };
    return (
        <Form className="issue-comment-box scroll-mb-4" onSubmit={submit} ref={box}>
            <TextField aria-label="Leave a comment" fullWidth onChange={change} value={body}>
                <TextArea
                    ref={writing}
                    maxLength={ISSUE_COMMENT_MAX_CHARS}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.currentTarget.form?.requestSubmit();
                        }
                    }}
                    placeholder="Leave a comment or @mention a Captain"
                    rows={3}
                />
            </TextField>
            <SettingsRowError>{error?.message ?? null}</SettingsRowError>
            <div className="flex justify-end">
                <Button isDisabled={!sent} size="sm" type="submit">
                    Comment
                </Button>
            </div>
        </Form>
    );
}
