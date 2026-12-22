import { Button, FieldError, Form, Input, Label, Modal, TextField } from '@heroui/react';
import type * as React from 'react';
import { useHeld } from '../../hooks/use-held.ts';
import { type ArtifactRenameTarget, selectRenameStem } from './artifact-rename.ts';
import { useArtifactRename } from './use-artifact-rename.ts';

export function ArtifactRenameDialog({
    onClose,
    serverId,
    target,
}: {
    onClose: () => void;
    serverId: string;
    target: ArtifactRenameTarget | null;
}) {
    const shown = useHeld(target);
    return shown ? (
        <RenameDialog
            isOpen={target !== null}
            key={shown.path}
            onClose={onClose}
            serverId={serverId}
            target={shown}
        />
    ) : null;
}

function RenameDialog({
    isOpen,
    onClose,
    serverId,
    target,
}: {
    isOpen: boolean;
    onClose: () => void;
    serverId: string;
    target: ArtifactRenameTarget;
}) {
    const { candidate, change, name, rename, revert } = useArtifactRename(serverId, target);
    const issue = candidate.status === 'invalid' ? candidate.message : null;

    function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        event.stopPropagation();
        if (candidate.status === 'ready') {
            rename(candidate.to);
            onClose();
        }
    }

    return (
        <Modal.Backdrop
            isDismissable
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open) {
                    revert();
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Rename {target.kind}</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <Form id="artifact-rename-form" onSubmit={submit}>
                            <TextField
                                fullWidth
                                isInvalid={issue !== null}
                                onChange={change}
                                value={name}
                                variant="secondary"
                            >
                                <Label>Name</Label>
                                <Input
                                    autoFocus
                                    onFocus={(event) =>
                                        selectRenameStem(event.currentTarget, target.kind)
                                    }
                                />
                                {issue ? <FieldError>{issue}</FieldError> : null}
                            </TextField>
                        </Form>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" type="button" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            form="artifact-rename-form"
                            isDisabled={candidate.status !== 'ready'}
                            type="submit"
                        >
                            Rename
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
