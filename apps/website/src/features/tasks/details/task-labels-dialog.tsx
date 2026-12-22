import type { TaskLabel } from '@haus/api';
import { Button, Form, Input, Modal, TextField } from '@heroui/react';
import { Delete02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { IconAction } from '../../../components/ui/icon-action.tsx';
import { useTaskLabelCreate } from '../../../hooks/servers/use-task-label-create.ts';
import { useTaskLabelDelete } from '../../../hooks/servers/use-task-label-delete.ts';
import { useTaskLabelUpdate } from '../../../hooks/servers/use-task-label-update.ts';
import { useTaskLabels } from '../../../hooks/servers/use-task-labels.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { useSavedField } from '../../../hooks/use-saved-field.ts';
import { useInlineFailure } from '../../../lib/use-inline-failure.ts';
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
    const newLabel = useFieldDraft(`server:${serverId}:newTaskLabel`, '');
    const name = newLabel.value.trim();
    const { closeOnceSaved, isClosing, track } = useCloseOnceSaved(() => onOpenChange(false));
    const { error, fail, reset } = useInlineFailure();

    function createLabel(event: React.FormEvent) {
        event.preventDefault();
        if (name) {
            reset();
            create
                .mutateAsync({ name, serverId })
                .then(() => newLabel.clearSent(newLabel.value), fail);
        }
    }

    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(next) => (next ? onOpenChange(next) : closeOnceSaved())}
        >
            <Modal.Container scroll="inside" size="lg">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Issue labels</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="grid gap-4">
                            <Form className="flex items-center gap-2" onSubmit={createLabel}>
                                <TextField
                                    aria-label="New issue label"
                                    className="flex-1"
                                    onChange={newLabel.change}
                                    value={newLabel.value}
                                    variant="secondary"
                                >
                                    <Input placeholder="New label" />
                                </TextField>
                                <Button
                                    isDisabled={!name}
                                    isPending={create.isPending}
                                    type="submit"
                                >
                                    Add label
                                </Button>
                            </Form>
                            <SettingsRowError>{(error ?? remove.error)?.message}</SettingsRowError>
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
                                            onRename={track}
                                            serverId={serverId}
                                        />
                                    ))}
                                </ul>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button
                            isPending={isClosing}
                            slot="close"
                            type="button"
                            variant="secondary"
                        >
                            Done
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function useCloseOnceSaved(close: () => void) {
    const [isClosing, startClosing] = React.useTransition();
    const saves = React.useRef(new Set<Promise<unknown>>());
    return {
        closeOnceSaved: () =>
            startClosing(async () => {
                const settled = await Promise.allSettled(saves.current);
                if (settled.every(({ status }) => status === 'fulfilled')) {
                    close();
                }
            }),
        isClosing,
        track: <Saved,>(save: Promise<Saved>) => {
            const settle = () => void saves.current.delete(save);
            saves.current.add(save);
            save.then(settle, settle);
            return save;
        },
    };
}

function TaskLabelRow({
    label,
    onDelete,
    onRename,
    serverId,
}: {
    label: TaskLabel;
    onDelete: () => void;
    onRename: (save: Promise<void>) => Promise<void>;
    serverId: string;
}) {
    const { rename } = useTaskLabelUpdate(serverId, label.id);
    const color = useTaskLabelUpdate(serverId, label.id);
    const [confirming, setConfirming] = React.useState(false);
    const name = useSavedField({
        draftKey: `taskLabel:${label.id}:name`,
        save: (next) => onRename(rename(next)),
        saved: label.name,
    });
    const error = name.error ?? color.error?.message;

    return (
        <li className="flex flex-wrap items-center gap-2 py-1">
            <LabelSwatchPicker color={label.color} onChange={color.setColor} />
            <TextField
                {...name.field}
                aria-label={`Rename ${label.name}`}
                className="flex-1"
                variant="secondary"
            >
                <Input {...name.input} />
            </TextField>
            <IconAction
                icon={Delete02Icon}
                label="Delete"
                onPress={() => setConfirming(true)}
                spokenLabel={`Delete ${label.name}`}
            />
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
            {error ? (
                <span className="text-danger basis-full text-sm" role="alert">
                    {error}
                </span>
            ) : null}
        </li>
    );
}
