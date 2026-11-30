import { Button, Form, Modal } from '@heroui/react';
import { Folder02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useId, useState } from 'react';
import { CompactCodeBlock } from '../../components/code/compact-code-block.tsx';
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
    currentPath?: string | null;
    description: string;
    heading: string;
    initialPath: string;
    picks: boolean;
    save: (path: string) => Promise<unknown>;
    saveDefault?: () => Promise<unknown>;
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
    currentPath,
    description,
    heading,
    initialPath,
    onClose,
    picks,
    save,
    saveDefault,
}: FolderPathDialogContent & { onClose: () => void }) {
    const formId = useId();
    const [edit, setEdit] = useState(() =>
        folderPathEdit(closedFolderPathEdit, { path: initialPath, type: 'open' })
    );
    const step = (event: FolderPathEvent) => setEdit((current) => folderPathEdit(current, event));
    const submit = (event: 'submit' | 'use-default') => {
        const next = folderPathEdit(edit, { type: event });
        setEdit(next);
        if (next.kind !== 'saving') {
            return;
        }
        const saving = next.choice === 'default' && saveDefault ? saveDefault() : save(next.path);
        saving.then(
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
    const savingChoice = edit.kind === 'saving' ? edit.choice : null;

    return (
        <>
            <Modal.Header>
                <Modal.Icon className="modal__icon--neutral">
                    <Icon className="size-5" icon={Folder02Icon} />
                </Modal.Icon>
                <Modal.Heading>{heading}</Modal.Heading>
                <p>{description}</p>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-4">
                {currentPath ? (
                    <CompactCodeBlock
                        code={currentPath}
                        copyLabel="Copy path"
                        label="Current folder"
                    />
                ) : null}
                <Form
                    id={formId}
                    onSubmit={(event) => {
                        event.preventDefault();
                        submit('submit');
                    }}
                >
                    <FolderPathField
                        error={folderPathError(edit)}
                        isDisabled={edit.kind === 'saving'}
                        label={currentPath ? 'New folder' : 'Folder'}
                        onChange={(next) => step({ path: next, type: 'change' })}
                        path={path}
                        picks={picks}
                    />
                </Form>
            </Modal.Body>
            <Modal.Footer>
                {saveDefault ? (
                    <Button
                        isDisabled={savingChoice === 'path'}
                        isPending={savingChoice === 'default'}
                        onPress={() => submit('use-default')}
                        variant="secondary"
                    >
                        Use default
                    </Button>
                ) : null}
                <Button isDisabled={savingChoice !== null} onPress={onClose} variant="secondary">
                    Cancel
                </Button>
                <Button
                    form={formId}
                    isDisabled={path.trim().length === 0 || savingChoice === 'default'}
                    isPending={savingChoice === 'path'}
                    type="submit"
                >
                    {confirmLabel}
                </Button>
            </Modal.Footer>
        </>
    );
}
