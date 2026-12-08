import { Button, FieldError, Form, InputGroup, Label, Modal, TextField } from '@heroui/react';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import type { ChannelAppearance } from './channel-appearance-fields.tsx';
import { ChannelAppearancePicker } from './channel-appearance-picker.tsx';
import { channelHandleIssue } from './channel-handle.ts';

interface ChannelCreateDialogProps {
    errorMessage: string | null;
    isPending: boolean;
    onClose: () => void;
    onSubmit: (input: { color: string | null; icon: string | null; name: string }) => Promise<void>;
    open: boolean;
}

export function ChannelCreateDialog({ open, onClose, ...form }: ChannelCreateDialogProps) {
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(nextOpen) => !nextOpen && onClose()}
        >
            <Modal.Container>
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    {open ? <ChannelCreateForm {...form} /> : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

type ChannelCreateFormProps = Omit<ChannelCreateDialogProps, 'onClose' | 'open'>;

function ChannelCreateForm({ errorMessage, isPending, onSubmit }: ChannelCreateFormProps) {
    const [name, setName] = React.useState('');
    const [appearance, setAppearance] = React.useState<ChannelAppearance>({
        color: null,
        icon: null,
    });
    const trimmedName = name.trim();
    const handleIssue = channelHandleIssue(name);
    const canSubmit = trimmedName.length > 0 && !handleIssue && !isPending;

    const handleSubmit = React.useEffectEvent(async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!canSubmit) {
            return;
        }

        await onSubmit({
            color: appearance.color,
            icon: appearance.icon,
            name: trimmedName,
        });
    });

    return (
        <>
            <Modal.Header>
                <Modal.Icon>
                    <ChannelIconBox color={appearance.color} icon={appearance.icon} size="modal" />
                </Modal.Icon>
                <Modal.Heading>New project</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <Form
                    className="flex flex-col gap-6"
                    id="channel-create-form"
                    onSubmit={handleSubmit}
                >
                    <TextField
                        fullWidth
                        isInvalid={Boolean(handleIssue)}
                        onChange={setName}
                        value={name}
                        variant="secondary"
                    >
                        <Label>Project name</Label>
                        <InputGroup className="channel-name-field" fullWidth variant="secondary">
                            <InputGroup.Prefix className="ps-1">
                                <ChannelAppearancePicker
                                    appearance={appearance}
                                    isDisabled={isPending}
                                    onChange={setAppearance}
                                />
                            </InputGroup.Prefix>
                            <InputGroup.Input autoFocus placeholder="planning" type="text" />
                        </InputGroup>
                        {handleIssue ? <FieldError>{handleIssue}</FieldError> : null}
                    </TextField>
                    <SettingsRowError>{errorMessage}</SettingsRowError>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button slot="close" type="button" variant="secondary">
                    Cancel
                </Button>
                <Button
                    form="channel-create-form"
                    isDisabled={!canSubmit}
                    isPending={isPending}
                    type="submit"
                >
                    Create
                </Button>
            </Modal.Footer>
        </>
    );
}
