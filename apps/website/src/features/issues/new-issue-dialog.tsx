import type { IssueState } from '@haus/api';
import { Button, Form, Input, Label, Modal, TextArea, TextField } from '@heroui/react';
import * as React from 'react';
import { useCreateIssue } from '../../hooks/issues/use-issue-mutations.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { useInlineFailure } from '../../lib/use-inline-failure.ts';
import { ProjectSelect } from '../chats/project-select.tsx';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function NewIssueDialog({
    initialProjectId,
    initialState,
    onClose,
    onCreated,
    open,
    serverId,
}: {
    initialState?: IssueState;
    initialProjectId: null | string;
    onClose: () => void;
    onCreated: (code: string) => void;
    open: boolean;
    serverId: string;
}) {
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(nextOpen) => !nextOpen && onClose()}
        >
            <Modal.Container>
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    {open ? (
                        <NewIssueForm
                            initialProjectId={initialProjectId}
                            initialState={initialState}
                            onCreated={onCreated}
                            serverId={serverId}
                        />
                    ) : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function NewIssueForm({
    initialProjectId,
    initialState,
    onCreated,
    serverId,
}: {
    initialState?: IssueState;
    initialProjectId: null | string;
    onCreated: (code: string) => void;
    serverId: string;
}) {
    const create = useCreateIssue();
    const { error, fail, reset } = useInlineFailure();
    const title = useFieldDraft(`server:${serverId}:newIssue:title`, '');
    const description = useFieldDraft(`server:${serverId}:newIssue:description`, '');
    const [projectId, setProjectId] = React.useState(initialProjectId);
    const formId = React.useId();
    const canSubmit = title.value.trim().length > 0 && projectId !== null && !create.isPending;
    const discard = () => {
        title.revert();
        description.revert();
    };

    const submit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!(canSubmit && projectId)) {
            return;
        }
        reset();
        const sent = { description: description.value, title: title.value };
        create
            .mutateAsync(
                {
                    description: sent.description.trim(),
                    state: initialState,
                    projectId,
                    serverId,
                    title: sent.title.trim(),
                },
                { onSuccess: ({ issue }) => onCreated(issue.code) }
            )
            .then(() => {
                title.clearSent(sent.title);
                description.clearSent(sent.description);
            }, fail);
    };

    return (
        <>
            <Modal.Header>
                <Modal.Heading>New issue</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <Form className="flex flex-col gap-4" id={formId} onSubmit={submit}>
                    <TextField
                        fullWidth
                        onChange={title.change}
                        value={title.value}
                        variant="secondary"
                    >
                        <Label>Title</Label>
                        <Input autoFocus placeholder="What needs doing" />
                    </TextField>
                    <ProjectSelect
                        aria-label="Project"
                        fullWidth
                        onSelect={setProjectId}
                        serverId={serverId}
                        value={projectId}
                    />
                    <TextField
                        fullWidth
                        onChange={description.change}
                        value={description.value}
                        variant="secondary"
                    >
                        <Label>Description</Label>
                        <TextArea placeholder="Add a description" rows={4} />
                    </TextField>
                    <SettingsRowError>{error?.message}</SettingsRowError>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button onPress={discard} slot="close" type="button" variant="secondary">
                    Cancel
                </Button>
                <Button
                    form={formId}
                    isDisabled={!canSubmit}
                    isPending={create.isPending}
                    type="submit"
                >
                    Create issue
                </Button>
            </Modal.Footer>
        </>
    );
}
