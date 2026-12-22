import { ItemCard } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import type { SecretsCapabilityView } from './secrets-capability-model.ts';

export function SecretsCapabilityRow({
    count,
    detail,
    onConnect,
}: {
    count: number;
    detail: string;
    onConnect?: (() => void) | undefined;
}) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>1Password</ItemCard.Title>
                {count === 0 ? <ItemCard.Description>{detail}</ItemCard.Description> : null}
            </ItemCard.Content>
            {onConnect ? (
                <ItemCard.Action>
                    <Button onPress={onConnect} size="sm" variant="secondary">
                        {count ? 'Add vault' : 'Connect'}
                    </Button>
                </ItemCard.Action>
            ) : null}
        </ItemCard>
    );
}

export function VaultRow({
    isBusy,
    name,
    onEdit,
    onDisconnect,
    onRefresh,
    view,
}: {
    isBusy: boolean;
    name: string;
    onEdit: () => void;
    onDisconnect: () => void;
    onRefresh: () => void;
    view: SecretsCapabilityView;
}) {
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>{name}</ItemCard.Title>
                {view.status === 'ready' ? (
                    <ItemCard.Description>{view.detail}</ItemCard.Description>
                ) : (
                    <ItemCard.Description>
                        {view.detail ? `${view.statusLabel} · ${view.detail}` : view.statusLabel}
                    </ItemCard.Description>
                )}
            </ItemCard.Content>
            {view.canDisconnect ? (
                <ItemCard.Action>
                    <Dropdown>
                        <Button
                            aria-label={`Actions for ${name}`}
                            isIconOnly
                            isPending={isBusy}
                            size="sm"
                            variant="ghost"
                        >
                            <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                        </Button>
                        <Dropdown.Popover placement="bottom end">
                            <Dropdown.Menu
                                onAction={(key) => {
                                    if (key === 'edit') {
                                        onEdit();
                                    } else if (key === 'refresh') {
                                        onRefresh();
                                    } else if (key === 'disconnect') {
                                        onDisconnect();
                                    }
                                }}
                            >
                                {view.canRefresh ? (
                                    <Dropdown.Item id="edit" textValue="Edit access">
                                        <Label>Edit access</Label>
                                    </Dropdown.Item>
                                ) : null}
                                {view.canRefresh ? (
                                    <Dropdown.Item
                                        id="refresh"
                                        isDisabled={isBusy}
                                        textValue="Refresh items"
                                    >
                                        <Label>Refresh items</Label>
                                    </Dropdown.Item>
                                ) : null}
                                <Dropdown.Item
                                    id="disconnect"
                                    isDisabled={isBusy}
                                    textValue="Disconnect vault"
                                    variant="danger"
                                >
                                    <Label>Disconnect vault</Label>
                                </Dropdown.Item>
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown>
                </ItemCard.Action>
            ) : null}
        </ItemCard>
    );
}
