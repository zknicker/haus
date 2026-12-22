import { ISSUE_COMMENT_MAX_CHARS, type Issue } from '@haus/api';
import { Button, Form, TextArea, TextField } from '@heroui/react';
import * as React from 'react';
import { useCommentIssue } from '../../hooks/issues/use-issue-mutations.ts';
import { useServerContext } from '../servers/server-context.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function IssueCommentBox({ issue }: { issue: Issue }) {
    const { server } = useServerContext();
    const { comment, error } = useCommentIssue(issue, server.viewerUserId);
    const [body, setBody] = React.useState('');
    const sent = body.trim();
    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!sent) {
            return;
        }
        setBody('');
        comment(sent).catch(() => setBody((later) => (later ? `${sent}\n\n${later}` : sent)));
    };
    return (
        <Form className="issue-comment-box" onSubmit={submit}>
            <TextField aria-label="Leave a comment" fullWidth onChange={setBody} value={body}>
                <TextArea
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
