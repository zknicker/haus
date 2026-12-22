import type { VaultUse, OnePasswordVault } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Label, ListBox, Modal } from '@heroui/react';
import { Key01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import type { OnePasswordConnectStep } from '../../hooks/servers/use-onepassword-connect.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { VaultUses } from './vault-uses.tsx';

export function SecretsConnectDialog({
    computerName,
    onClose,
    onConnect,
    onRetry,
    state,
}: {
    computerName: string;
    onClose: () => void;
    onConnect: (account: string, vault: OnePasswordVault, use: VaultUse) => void;
    onRetry: () => void;
    state: OnePasswordConnectStep;
}) {
    const [use, setUse] = useState<VaultUse | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const vaults = state.step === 'choosing' ? state.vaults : [];
    const selected = vaults.find((vault) => vault.id === selectedId) ?? null;

    return (
        <Modal.Backdrop
            isDismissable={state.step !== 'creating'}
            isOpen
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    {state.step === 'creating' ? null : <Modal.CloseTrigger />}
                    <Modal.Header>
                        <Modal.Icon className="modal__icon--neutral">
                            <Icon className="size-5" icon={Key01Icon} />
                        </Modal.Icon>
                        <Modal.Heading>Connect 1Password</Modal.Heading>
                        <p>
                            All Agents with access to {computerName} share this vault. Choose how
                            they can use it.
                        </p>
                    </Modal.Header>
                    <Modal.Body>
                        {state.step === 'choosing' ? (
                            <div className="flex flex-col gap-3">
                                <ListBox
                                    aria-label="Vault"
                                    items={vaults}
                                    onSelectionChange={(keys) => {
                                        const [key] = keys === 'all' ? [] : [...keys];
                                        setSelectedId(typeof key === 'string' ? key : null);
                                    }}
                                    selectedKeys={selectedId ? [selectedId] : []}
                                    selectionMode="single"
                                >
                                    {(vault) => (
                                        <ListBox.Item id={vault.id} textValue={vault.name}>
                                            <Label>{vault.name}</Label>
                                            <ListBox.ItemIndicator />
                                        </ListBox.Item>
                                    )}
                                </ListBox>
                                <VaultUses onChange={setUse} value={use} />
                            </div>
                        ) : (
                            <ItemCardGroup>
                                <ItemCard>
                                    <ItemCard.Content>
                                        <ItemCard.Title aria-live="polite">
                                            {stepTitle(state)}
                                        </ItemCard.Title>
                                        <ItemCard.Description>
                                            {stepDescription(state)}
                                        </ItemCard.Description>
                                    </ItemCard.Content>
                                    {state.step === 'approving' || state.step === 'creating' ? (
                                        <ItemCard.Action>
                                            <LoadingMark color="accent" />
                                        </ItemCard.Action>
                                    ) : null}
                                </ItemCard>
                            </ItemCardGroup>
                        )}
                        <SettingsRowError>
                            {state.step === 'failed' ? state.message : null}
                        </SettingsRowError>
                    </Modal.Body>
                    <Modal.Footer>
                        {state.step === 'choosing' ? (
                            <>
                                <Button onPress={onClose} variant="secondary">
                                    Cancel
                                </Button>
                                <Button
                                    isDisabled={!selected || !use}
                                    onPress={() => {
                                        if (selected && use) {
                                            onConnect(state.account, selected, use);
                                        }
                                    }}
                                >
                                    Connect vault
                                </Button>
                            </>
                        ) : state.step === 'failed' ? (
                            <>
                                <Button onPress={onClose} variant="secondary">
                                    Close
                                </Button>
                                <Button onPress={onRetry}>Try again</Button>
                            </>
                        ) : state.step === 'connected' ? (
                            <Button onPress={onClose}>Done</Button>
                        ) : (
                            <Button
                                isDisabled={state.step === 'creating'}
                                onPress={onClose}
                                variant="secondary"
                            >
                                Close
                            </Button>
                        )}
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function stepTitle(state: OnePasswordConnectStep) {
    switch (state.step) {
        case 'idle':
        case 'approving':
            return 'Waiting for 1Password';
        case 'creating':
            return `Creating access to “${state.vault.name}”`;
        case 'connected':
            return `Connected to “${state.vault.name}”`;
        case 'failed':
            return 'Could not connect';
        case 'choosing':
            return 'Choose a vault';
    }
}

function stepDescription(state: OnePasswordConnectStep) {
    switch (state.step) {
        case 'idle':
        case 'approving':
            return 'Approve the request in the 1Password app.';
        case 'creating':
            return 'Approve the read-only service account in 1Password. Setting up the device can take a minute.';
        case 'connected':
            return 'You can change access from the vault menu.';
        case 'failed':
            return 'Check the vault status before retrying.';
        case 'choosing':
            return '';
    }
}
