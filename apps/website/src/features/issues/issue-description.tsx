import { ISSUE_DESCRIPTION_MAX_CHARS, type Issue } from '@haus/api';
import { Button, TextArea, TextField } from '@heroui/react';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { savedOrThrow } from '../../lib/instant-write.ts';
import { ReferenceMarkdown } from '../mentions/reference-markdown.tsx';
import { readReferenceMentions } from '../mentions/reference-mentions.ts';
import { useReferenceDirectory } from '../mentions/use-reference-directory.ts';
import { useIssuePatch } from './use-issue-patch.ts';

export function IssueDescription({ issue }: { issue: Issue }) {
    const patch = useIssuePatch();
    const { change, commit, isEditing, revert, value } = useFieldDraft(issue.description);
    if (isEditing) {
        return (
            <DescriptionEditor
                draft={value}
                onCancel={revert}
                onDraftChange={change}
                onSave={() => commit(() => savedOrThrow(patch(issue, { description: value })))}
            />
        );
    }
    if (!issue.description) {
        return (
            <Button className="self-start" onPress={() => change('')} size="sm" variant="ghost">
                Add description
            </Button>
        );
    }
    return (
        <div className="issue-description">
            <DescriptionBody issue={issue} />
            <Button
                className="self-start"
                onPress={() => change(issue.description)}
                size="sm"
                variant="ghost"
            >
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

function DescriptionEditor({
    draft,
    onCancel,
    onDraftChange,
    onSave,
}: {
    draft: string;
    onCancel: () => void;
    onDraftChange: (draft: string) => void;
    onSave: () => void;
}) {
    return (
        <div className="flex flex-col gap-2">
            <TextField aria-label="Description" fullWidth onChange={onDraftChange} value={draft}>
                <TextArea autoFocus maxLength={ISSUE_DESCRIPTION_MAX_CHARS} rows={6} />
            </TextField>
            <div className="flex items-center gap-2">
                <Button onPress={onSave} size="sm">
                    Save
                </Button>
                <Button onPress={onCancel} size="sm" variant="ghost">
                    Cancel
                </Button>
            </div>
        </div>
    );
}
