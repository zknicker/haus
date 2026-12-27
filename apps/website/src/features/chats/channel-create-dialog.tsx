import { Button, FieldError, Form, Input, Label, Modal, TextField } from '@heroui/react';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { useChannelCreate } from '../../hooks/servers/use-channel-create.ts';
import { useServer } from '../../hooks/servers/use-server.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { channelNameIssue, dashSpaces } from './channel-handle.ts';
import { ChannelMemberPicker } from './channel-member-picker.tsx';
import { peopleWhere, useChannelPeople } from './use-channel-people.ts';

export function ChannelCreateDialog({
    onClose,
    onOpen,
    open,
    serverId,
    slug,
}: {
    onClose: () => void;
    onOpen: (chatId: string) => void;
    open: boolean;
    serverId: string;
    slug: string;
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
                        <ChannelCreateForm
                            onOpen={(chatId) => {
                                onClose();
                                onOpen(chatId);
                            }}
                            serverId={serverId}
                            slug={slug}
                        />
                    ) : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function ChannelCreateForm({
    onOpen,
    serverId,
    slug,
}: {
    onOpen: (chatId: string) => void;
    serverId: string;
    slug: string;
}) {
    const create = useChannelCreate();
    const viewerUserId = useServer(slug).data?.viewerUserId;
    const others = peopleWhere(useChannelPeople(serverId), (id) => id !== viewerUserId);
    const [name, setName] = React.useState('');
    const [memberIds, setMemberIds] = React.useState<readonly string[]>([]);
    const nameIssue = channelNameIssue(name);
    const canSubmit = name.trim().length > 0 && !nameIssue && !create.isPending;

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!canSubmit) {
            return;
        }

        const chosen = peopleWhere(others, (id) => memberIds.includes(id));
        create.mutate(
            {
                agentIds: chosen.captains.map(({ id }) => id),
                name: name.trim(),
                serverId,
                userIds: chosen.people.map(({ id }) => id),
            },
            { onSuccess: ({ chat }) => onOpen(chat.id) }
        );
    }

    return (
        <>
            <Modal.Header>
                <Modal.Icon>
                    <ChannelIconBox size="modal" />
                </Modal.Icon>
                <Modal.Heading>New channel</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <Form
                    className="flex flex-col gap-3"
                    id="channel-create-form"
                    onSubmit={handleSubmit}
                >
                    <TextField
                        fullWidth
                        isDisabled={create.isPending}
                        isInvalid={Boolean(nameIssue)}
                        onChange={(value) => setName(dashSpaces(value))}
                        value={name}
                        variant="secondary"
                    >
                        <Label>Channel name</Label>
                        <Input autoComplete="off" autoFocus placeholder="planning" type="text" />
                        {nameIssue ? <FieldError>{nameIssue}</FieldError> : null}
                    </TextField>
                    <ChannelMemberPicker
                        choices={others}
                        isDisabled={create.isPending}
                        onChange={setMemberIds}
                        selected={memberIds}
                    />
                    <SettingsRowError>{create.error?.message}</SettingsRowError>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button slot="close" type="button" variant="secondary">
                    Cancel
                </Button>
                <Button
                    form="channel-create-form"
                    isDisabled={!canSubmit}
                    isPending={create.isPending}
                    type="submit"
                >
                    Create
                </Button>
            </Modal.Footer>
        </>
    );
}
