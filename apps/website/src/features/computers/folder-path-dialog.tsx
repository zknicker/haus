import { Button, Form, Modal } from '@heroui/react';
import { Folder02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useId, useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import {
    closedFolderPathEdit,
    type FolderPathEvent,
    folderPathEdit,
    folderPathError,
} from './folder-path-edit.ts';
import { FolderPathField } from './folder-path-field.tsx';

interface FolderPathDialogContent {
    confirmLabel: string;
    description: string;
    heading: string;
    initialPath: string;
    picks: boolean;
    save: (path: string) => Promise<unknown>;
}

export function FolderPathDialog({
    onClose,
    open,
    ...content
}: FolderPathDialogContent & { onClose: () => void; open: boolean }) {
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    {open ? <FolderPathForm {...content} onClose={onClose} /> : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function FolderPathForm({
    confirmLabel,
    description,
    heading,
    initialPath,
    onClose,
    picks,
    save,
}: FolderPathDialogContent & { onClose: () => void }) {
    const formId = useId();
    const [edit, setEdit] = useState(() =>
        folderPathEdit(closedFolderPathEdit, { path: initialPath, type: 'open' })
    );
    const step = (event: FolderPathEvent) => setEdit((current) => folderPathEdit(current, event));
    const submit = () => {
        const next = folderPathEdit(edit, { type: 'submit' });
        setEdit(next);
        if (next.kind !== 'saving') {
            return;
        }
        save(next.path).then(
            () => {
                step({ type: 'saved' });
                onClose();
            },
            (error: unknown) =>
                step({
                    message: error instanceof Error ? error.message : 'Try again.',
                    type: 'failed',
                })
        );
    };
    const path = edit.kind === 'closed' ? '' : edit.path;

    return (
        <>
            <Modal.Header>
                <Modal.Icon className="modal__icon--neutral">
                    <Icon className="size-5" icon={Folder02Icon} />
                </Modal.Icon>
                <Modal.Heading>{heading}</Modal.Heading>
                <p>{description}</p>
            </Modal.Header>
            <Modal.Body>
                <Form
                    id={formId}
                    onSubmit={(event) => {
                        event.preventDefault();
                        submit();
                    }}
                >
                    <FolderPathField
                        error={folderPathError(edit)}
                        isDisabled={edit.kind === 'saving'}
                        label="Folder"
                        onChange={(next) => step({ path: next, type: 'change' })}
                        path={path}
                        picks={picks}
                    />
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button isDisabled={edit.kind === 'saving'} onPress={onClose} variant="secondary">
                    Cancel
                </Button>
                <Button
                    form={formId}
                    isDisabled={path.trim().length === 0}
                    isPending={edit.kind === 'saving'}
                    type="submit"
                >
                    {confirmLabel}
                </Button>
            </Modal.Footer>
        </>
    );
}
