import { ISSUE_DESCRIPTION_MAX_CHARS, type Issue } from '@haus/api';
import { Button } from '@heroui/react';
import { useUpdateIssue } from '../../hooks/issues/use-issue-mutations.ts';
import { savedOrThrow } from '../../lib/instant-write.ts';
import { ReferenceMarkdown } from '../mentions/reference-markdown.tsx';
import { readReferenceMentions } from '../mentions/reference-mentions.ts';
import { useReferenceDirectory } from '../mentions/use-reference-directory.ts';
import { DescriptionEditor, useDescriptionEditor } from './description-editor.tsx';

export function IssueDescription({ issue }: { issue: Issue }) {
    const patch = useUpdateIssue('inline');
    const { editor, isEditing, opener } = useDescriptionEditor({
        draftKey: `issue:${issue.id}:description`,
        save: (description) => savedOrThrow(patch(issue, { description })),
        saved: issue.description,
    });
    if (isEditing) {
        return <DescriptionEditor {...editor} maxLength={ISSUE_DESCRIPTION_MAX_CHARS} />;
    }
    if (!issue.description) {
        return (
            <Button {...opener} className="self-start" size="sm" variant="ghost">
                Add description
            </Button>
        );
    }
    return (
        <div className="issue-description">
            <DescriptionBody issue={issue} />
            <Button {...opener} className="self-start" size="sm" variant="ghost">
                Edit description
            </Button>
        </div>
    );
}

function DescriptionBody({ issue }: { issue: Issue }) {
    const directory = useReferenceDirectory(issue.serverId);
    const mentions = readReferenceMentions(issue.description, [], directory);
    return (
        <ReferenceMarkdown
            className="issue-prose"
            content={issue.description}
            mentions={mentions}
            serverId={issue.serverId}
        />
    );
}
