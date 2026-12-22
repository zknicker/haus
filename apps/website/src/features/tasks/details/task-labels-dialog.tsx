import type { TaskLabel } from '@haus/api';
import { Button, Form, Input, Modal, TextField } from '@heroui/react';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { useTaskLabelCreate } from '../../../hooks/servers/use-task-label-create.ts';
import { useTaskLabelDelete } from '../../../hooks/servers/use-task-label-delete.ts';
import { useTaskLabelUpdate } from '../../../hooks/servers/use-task-label-update.ts';
import { useTaskLabels } from '../../../hooks/servers/use-task-labels.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';
import { LabelSwatchPicker } from './label-swatch-picker.tsx';

export function TaskLabelsDialog({
    onOpenChange,
    open,
    serverId,
}: {
    onOpenChange: (open: boolean) => void;
    open: boolean;
    serverId: string;
}) {
    const labels = useTaskLabels(serverId, { enabled: open }).data ?? [];
    const create = useTaskLabelCreate();
    const remove = useTaskLabelDelete(serverId);
    const [name, setName] = React.useState('');

    async function createLabel(event: React.FormEvent) {
        event.preventDefault();
        const nextName = name.trim();
        if (!nextName) {
            return;
        }
        await create.mutateAsync({ name: nextName, serverId });
        setName('');
    }

    return (
        <Modal.Backdrop isDismissable isOpen={open} onOpenChange={onOpenChange}>
            <Modal.Container scroll="inside" size="lg">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Issue labels</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="grid gap-4">
                            <Form className="flex items-end gap-2" onSubmit={createLabel}>
                                <TextField
                                    aria-label="New issue label"
                                    className="flex-1"
                                    onChange={setName}
                                    value={name}
                                    variant="secondary"
                                >
                                    <Input placeholder="New label" />
                                </TextField>
                                <Button
                                    isDisabled={!name.trim()}
                                    isPending={create.isPending}
                                    type="submit"
                                >
                                    Add label
                                </Button>
                            </Form>
                            <SettingsRowError>
                                {(create.error ?? remove.error)?.message}
                            </SettingsRowError>
                            {labels.length === 0 ? (
                                <p className="text-muted py-4 text-center text-sm">
                                    No issue labels yet.
                                </p>
                            ) : (
                                <ul className="grid max-h-72 gap-1 overflow-y-auto">
                                    {labels.map((label) => (
                                        <TaskLabelRow
                                            key={label.id}
                                            label={label}
                                            onDelete={() => remove.remove(label.id)}
                                            serverId={serverId}
                                        />
                                    ))}
                                </ul>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" type="button" variant="secondary">
                            Done
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function TaskLabelRow({
    label,
    onDelete,
    serverId,
}: {
    label: TaskLabel;
    onDelete: () => void;
    serverId: string;
}) {
    const update = useTaskLabelUpdate(serverId, label.id);
    const [confirming, setConfirming] = React.useState(false);
    const name = useFieldDraft(label.name);

    const commitName = () => {
        const nextName = name.value.trim();
        if (!nextName || nextName === label.name) {
            name.revert();
            return;
        }
        void name.commit(() => update.rename(nextName));
    };

    return (
        <li className="flex flex-wrap items-center gap-2 py-1">
            <LabelSwatchPicker color={label.color} onChange={update.setColor} />
            <TextField
                aria-label={`Rename ${label.name}`}
                className="flex-1"
                onChange={name.change}
                value={name.value}
                variant="secondary"
            >
                <Input
                    onBlur={commitName}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.currentTarget.blur();
                        }
                    }}
                />
            </TextField>
            <Button
                aria-label={`Delete ${label.name}`}
                onPress={() => setConfirming(true)}
                size="sm"
                variant="danger-soft"
            >
                Delete
            </Button>
            <ConfirmDialog
                body="This removes the label from every issue immediately."
                confirmLabel="Delete"
                heading={`Delete “${label.name}”?`}
                isOpen={confirming}
                onConfirm={() => {
                    setConfirming(false);
                    onDelete();
                }}
                onOpenChange={setConfirming}
                status="danger"
            />
            {update.error ? (
                <span className="text-danger basis-full text-sm" role="alert">
                    {update.error.message}
                </span>
            ) : null}
        </li>
    );
}
