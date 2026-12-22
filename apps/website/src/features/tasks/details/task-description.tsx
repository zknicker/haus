import { TASK_DESCRIPTION_MAX_CHARS, type TaskDetail } from '@haus/api';
import { Button, Disclosure, TextArea, TextField } from '@heroui/react';
import { useNavigate } from 'react-router-dom';
import { useUpdateTask } from '../../../hooks/tasks/use-update-task.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { ReferenceMarkdown } from '../../mentions/reference-markdown.tsx';
import { readReferenceMentions } from '../../mentions/reference-mentions.ts';
import { useReferenceDirectory } from '../../mentions/use-reference-directory.ts';
import { useChatReferenceActivation } from '../../servers/chat/use-chat-reference-activation.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';

type DescribedTask = Pick<
    TaskDetail,
    'description' | 'descriptionContent' | 'descriptionTaskLinks' | 'id' | 'serverId' | 'version'
>;

export function TaskDescription({ task }: { task: DescribedTask }) {
    const { error, reset, update } = useUpdateTask();
    const { change, commit, isEditing, revert, value } = useFieldDraft(task.description);

    if (isEditing) {
        return (
            <DescriptionEditor
                draft={value}
                error={error}
                onCancel={() => {
                    reset();
                    revert();
                }}
                onDraftChange={change}
                onSave={() => commit(() => update(task, { description: value }))}
            />
        );
    }
    if (!task.description) {
        return (
            <Button
                className="task-description-add"
                onPress={() => change('')}
                size="sm"
                variant="ghost"
            >
                Add description
            </Button>
        );
    }
    return (
        <Disclosure aria-label="Description" className="task-rail-section" defaultExpanded>
            <Disclosure.Heading>
                <Button size="sm" slot="trigger" variant="ghost">
                    Description
                    <Disclosure.Indicator />
                </Button>
            </Disclosure.Heading>
            <Disclosure.Content>
                <Disclosure.Body className="task-description-body">
                    <DescriptionBody task={task} />
                    <Button onPress={() => change(task.description)} size="sm" variant="ghost">
                        Edit description
                    </Button>
                </Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    );
}

function DescriptionEditor({
    draft,
    error,
    onCancel,
    onDraftChange,
    onSave,
}: {
    draft: string;
    error: Error | undefined;
    onCancel: () => void;
    onDraftChange: (draft: string) => void;
    onSave: () => void;
}) {
    return (
        <div className="flex flex-col gap-2">
            <TextField aria-label="Description" fullWidth onChange={onDraftChange} value={draft}>
                <TextArea autoFocus maxLength={TASK_DESCRIPTION_MAX_CHARS} rows={6} />
            </TextField>
            <SettingsRowError>{error?.message}</SettingsRowError>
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

export function DescriptionBody({ task }: { task: DescribedTask }) {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const directory = useReferenceDirectory(task.serverId);
    const activateReference = useChatReferenceActivation((chatId) =>
        navigate(serverChatRoute(server.slug, chatId))
    );
    const mentions = readReferenceMentions(
        task.descriptionContent,
        task.descriptionTaskLinks,
        directory
    );

    return (
        <ReferenceMarkdown
            content={task.descriptionContent}
            mentions={mentions}
            onReferenceActivate={activateReference}
            previewReferences
            serverId={task.serverId}
        />
    );
}
