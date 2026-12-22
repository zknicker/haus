import type { Chat } from '@haus/api';
import { Button, Form, Modal, toast } from '@heroui/react';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { useChannelUpdate } from '../../hooks/servers/use-channel-update.ts';
import { type ChannelAppearance, ChannelAppearanceFields } from './channel-appearance-fields.tsx';
import { channelNoun } from './channel-noun.ts';

export function ChannelAppearanceDialog({ chat, onClose }: { chat: Chat; onClose: () => void }) {
    const { update } = useChannelUpdate(chat);
    const [appearance, setAppearance] = React.useState<ChannelAppearance>({
        color: chat.color,
        icon: chat.icon,
    });
    const isUnchanged = appearance.color === chat.color && appearance.icon === chat.icon;

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isUnchanged) {
            return;
        }

        onClose();
        update({ color: appearance.color, icon: appearance.icon }).then(
            () => toast.success(`${channelNoun(chat).label} appearance updated`),
            () => undefined
        );
    }

    return (
        <Modal.Backdrop isDismissable isOpen onOpenChange={(open) => !open && onClose()}>
            <Modal.Container>
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Icon>
                            <ChannelIconBox
                                color={appearance.color}
                                icon={appearance.icon}
                                size="modal"
                            />
                        </Modal.Icon>
                        <Modal.Heading>Icon &amp; color</Modal.Heading>
                        <p>How #{chat.name} looks in the sidebar and across the app.</p>
                    </Modal.Header>
                    <Modal.Body>
                        <Form
                            className="flex flex-col gap-2"
                            id="channel-appearance-form"
                            onSubmit={handleSubmit}
                        >
                            <ChannelAppearanceFields
                                appearance={appearance}
                                gridSize="tall"
                                onChange={setAppearance}
                            />
                        </Form>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" type="button" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            form="channel-appearance-form"
                            isDisabled={isUnchanged}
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
