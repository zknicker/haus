import type { Chat } from '@haus/api';
import { Button, FieldError, Form, Input, Label, Modal, TextField } from '@heroui/react';
import * as React from 'react';
import { useChannelRename } from '../../hooks/servers/use-channel-rename.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { channelNameIssue, dashSpaces } from './channel-handle.ts';

export function ChannelRenameDialog({ chat, onClose }: { chat: Chat; onClose: () => void }) {
    const { error, rename } = useChannelRename(chat);
    const [isPending, startSave] = React.useTransition();
    const [name, setName] = React.useState(chat.name ?? '');
    const trimmedName = name.trim();
    const nameIssue = channelNameIssue(name);
    const canSubmit =
        trimmedName.length > 0 && !nameIssue && trimmedName !== chat.name && !isPending;

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!canSubmit) {
            return;
        }

        startSave(() => rename(trimmedName).then(onClose, () => undefined));
    }

    return (
        <Modal.Backdrop isDismissable isOpen onOpenChange={(open) => !open && onClose()}>
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Rename channel</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <Form
                            className="flex flex-col gap-4"
                            id="channel-rename-form"
                            onSubmit={handleSubmit}
                        >
                            <TextField
                                fullWidth
                                isDisabled={isPending}
                                isInvalid={Boolean(nameIssue)}
                                onChange={(value) => setName(dashSpaces(value))}
                                value={name}
                                variant="secondary"
                            >
                                <Label>Channel name</Label>
                                <Input autoComplete="off" autoFocus type="text" />
                                {nameIssue ? <FieldError>{nameIssue}</FieldError> : null}
                            </TextField>
                            <SettingsRowError>{error?.message}</SettingsRowError>
                        </Form>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" type="button" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            form="channel-rename-form"
                            isDisabled={!canSubmit}
                            isPending={isPending}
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
