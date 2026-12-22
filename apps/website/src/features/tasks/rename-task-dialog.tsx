import { type Task, taskTitleSchema } from '@haus/api';
import { Button, FieldError, Form, Input, Label, Modal, TextField } from '@heroui/react';
import * as React from 'react';
import { useUpdateTask } from '../../hooks/tasks/use-update-task.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';

const formId = 'rename-task-form';

export function RenameTaskDialog({
    onClose,
    task,
}: {
    onClose: () => void;
    task: Pick<Task, 'id' | 'serverId' | 'title' | 'version'>;
}) {
    const { update } = useUpdateTask();
    const title = useFieldDraft(`task:${task.id}:rename`, task.title);
    const [error, setError] = React.useState<string | null>(null);

    const cancel = () => {
        title.revert();
        onClose();
    };
    const submit = () => {
        const parsed = taskTitleSchema.safeParse(title.value);
        if (!parsed.success) {
            setError('Give this task a title.');
            return;
        }
        if (parsed.data === task.title) {
            cancel();
            return;
        }
        void title.commit(title.value, () => update(task, { title: parsed.data }));
        onClose();
    };

    return (
        <Modal.Backdrop
            isDismissable
            isOpen
            onOpenChange={(open) => {
                if (!open) {
                    cancel();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Rename task</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <Form
                            id={formId}
                            onSubmit={(event) => {
                                event.preventDefault();
                                submit();
                            }}
                        >
                            <TextField
                                autoFocus
                                fullWidth
                                isInvalid={error !== null}
                                onChange={(value) => {
                                    title.change(value);
                                    setError(null);
                                }}
                                value={title.value}
                                variant="secondary"
                            >
                                <Label>Title</Label>
                                <Input autoComplete="off" />
                                <FieldError>{error}</FieldError>
                            </TextField>
                        </Form>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onPress={cancel} slot="close" type="button" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            form={formId}
                            isDisabled={title.value.trim().length === 0}
                            type="submit"
                        >
                            Save
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
