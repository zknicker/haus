import type { Chat } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Dropdown, Header, Label, Modal, Separator } from '@heroui/react';
import { UserMinus01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { AddButton } from '../../components/ui/add-button.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { IconAction } from '../../components/ui/icon-action.tsx';
import { useChannelMembers } from '../../hooks/servers/use-channel-members.ts';
import { useChat } from '../../hooks/servers/use-chat.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import {
    type ChannelPeople,
    type ChannelPerson,
    peopleWhere,
    useChannelPeople,
} from './use-channel-people.ts';

export function ChannelMembersDialog({
    chat,
    onClose,
    viewerUserId,
}: {
    chat: Chat;
    onClose: () => void;
    viewerUserId: string;
}) {
    const channel = useChat(chat.serverId, chat.id).data ?? chat;
    const everyone = useChannelPeople(chat.serverId);
    const { add, error, remove } = useChannelMembers('inline');
    const joined = new Set([...channel.participantAgentIds, ...channel.participantUserIds]);
    const members = peopleWhere(everyone, (id) => joined.has(id));
    const outsiders = peopleWhere(everyone, (id) => !joined.has(id));
    const rows = [
        ...members.people.map((person) => ({ member: { userId: person.id }, person })),
        ...members.captains.map((person) => ({ member: { agentId: person.id }, person })),
    ];

    return (
        <Modal.Backdrop isDismissable isOpen onOpenChange={(open) => !open && onClose()}>
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Icon>
                            <ChannelIconBox size="modal" />
                        </Modal.Icon>
                        <Modal.Heading>{channel.name}</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <ItemCardGroup variant="transparent">
                            <ItemCardGroup.Header>
                                <ItemCardGroup.Title>
                                    Members
                                    <span className="sr-only"> </span>
                                    <span className="text-muted ms-2 tabular-nums">
                                        {rows.length}
                                    </span>
                                </ItemCardGroup.Title>
                                <AddMemberMenu
                                    onAdd={(member) => void add(channel, member)}
                                    outsiders={outsiders}
                                />
                            </ItemCardGroup.Header>
                            {rows.length > 0 ? (
                                <ItemCardGroup>
                                    {rows.map(({ member, person }, index) => (
                                        <React.Fragment key={person.id}>
                                            {index > 0 ? <Separator /> : null}
                                            <ItemCard>
                                                <EntityAvatar
                                                    name={person.name}
                                                    size="sm"
                                                    src={person.avatarUrl}
                                                />
                                                <ItemCard.Content>
                                                    <ItemCard.Title>{person.name}</ItemCard.Title>
                                                </ItemCard.Content>
                                                {person.id === viewerUserId ? null : (
                                                    <ItemCard.Action>
                                                        <IconAction
                                                            icon={UserMinus01Icon}
                                                            label="Remove"
                                                            onPress={() =>
                                                                void remove(channel, member)
                                                            }
                                                            spokenLabel={`Remove ${person.name}`}
                                                        />
                                                    </ItemCard.Action>
                                                )}
                                            </ItemCard>
                                        </React.Fragment>
                                    ))}
                                </ItemCardGroup>
                            ) : null}
                            <SettingsRowError>{error?.message}</SettingsRowError>
                        </ItemCardGroup>
                    </Modal.Body>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function AddMemberMenu({
    onAdd,
    outsiders: { captains, people },
}: {
    onAdd: (member: { agentIds: string[]; userIds: string[] }) => void;
    outsiders: ChannelPeople;
}) {
    if (captains.length === 0 && people.length === 0) {
        return null;
    }

    return (
        <Dropdown>
            <AddButton label="Add member" />
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    onAction={(key) => {
                        const id = String(key);
                        onAdd(
                            captains.some((captain) => captain.id === id)
                                ? { agentIds: [id], userIds: [] }
                                : { agentIds: [], userIds: [id] }
                        );
                    }}
                >
                    {outsiderSection('Captains', captains)}
                    {outsiderSection('People', people)}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}

function outsiderSection(title: string, people: readonly ChannelPerson[]) {
    return people.length > 0 ? (
        <Dropdown.Section>
            <Header>{title}</Header>
            {people.map(({ avatarUrl, id, name }) => (
                <Dropdown.Item id={id} key={id} textValue={name}>
                    <EntityAvatar name={name} size="sm" src={avatarUrl} />
                    <Label>{name}</Label>
                </Dropdown.Item>
            ))}
        </Dropdown.Section>
    ) : null;
}
