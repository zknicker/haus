import { captainFolderNameSchema } from '@haus/api';
import { Button, FieldError, Form, Input, Label, Modal, TextField } from '@heroui/react';
import * as React from 'react';

const formId = 'captain-folder-form';

export type CaptainFolderDialogState =
    | { agentId?: string; kind: 'create' }
    | { folderId: string; kind: 'rename'; name: string };

export function CaptainFolderDialog({
    onClose,
    onSubmit,
    state,
}: {
    onClose: () => void;
    onSubmit: (name: string) => void;
    state: CaptainFolderDialogState;
}) {
    const initialName = state.kind === 'rename' ? state.name : '';
    const [name, setName] = React.useState(initialName);
    const [error, setError] = React.useState<string | null>(null);

    const submit = () => {
        const parsed = captainFolderNameSchema.safeParse(name);
        if (!parsed.success) {
            setError('Give this folder a name of up to 60 characters.');
            return;
        }
        if (parsed.data !== initialName) {
            onSubmit(parsed.data);
        }
        onClose();
    };

    return (
        <Modal.Backdrop
            isDismissable
            isOpen
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>
                            {state.kind === 'create' ? 'New folder' : 'Rename folder'}
                        </Modal.Heading>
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
                                    setName(value);
                                    setError(null);
                                }}
                                value={name}
                                variant="secondary"
                            >
                                <Label>Name</Label>
                                <Input autoComplete="off" />
                                <FieldError>{error}</FieldError>
                            </TextField>
                        </Form>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onPress={onClose} slot="close" type="button" variant="secondary">
                            Cancel
                        </Button>
                        <Button form={formId} isDisabled={name.trim().length === 0} type="submit">
                            {state.kind === 'create' ? 'Create' : 'Save'}
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
