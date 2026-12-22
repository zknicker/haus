import type { VaultUse } from '@haus/api';
import { Checkbox, Description, Modal, Button } from '@heroui/react';
import { useState } from 'react';

export function VaultUses({
    value,
    onChange,
}: {
    value: VaultUse | null;
    onChange: (use: VaultUse | null) => void;
}) {
    const commands = value === 'commands' || value === 'both';
    const browser = value === 'browser' || value === 'both';
    function select(shell: boolean, web: boolean) {
        if (shell && web) {
            onChange('both');
        } else if (shell) {
            onChange('commands');
        } else if (web) {
            onChange('browser');
        } else {
            onChange(null);
        }
    }
    return (
        <div className="flex flex-col gap-3">
            <Checkbox isSelected={commands} onChange={(checked) => select(checked, browser)}>
                <Checkbox.Content>
                    <Checkbox.Control>
                        <Checkbox.Indicator />
                    </Checkbox.Control>
                    Command-line secrets
                </Checkbox.Content>
                <Description>Use keys and passwords with haus-secrets.</Description>
            </Checkbox>
            <Checkbox isSelected={browser} onChange={(checked) => select(commands, checked)}>
                <Checkbox.Content>
                    <Checkbox.Control>
                        <Checkbox.Indicator />
                    </Checkbox.Control>
                    Browser autofill
                </Checkbox.Content>
                <Description>Fill matching HTTPS sign-in forms in Chrome.</Description>
            </Checkbox>
            <p className="text-muted text-sm">
                1Password grants read access to the whole vault. These settings control how Haus
                uses it. Agents share the same Mac user account.
            </p>
        </div>
    );
}

export function EditVaultDialog({
    name,
    initialUse,
    onSave,
    onClose,
    isPending,
}: {
    name: string;
    initialUse: VaultUse;
    onSave: (use: VaultUse) => void;
    onClose: () => void;
    isPending: boolean;
}) {
    const [value, setValue] = useState<VaultUse | null>(initialUse);
    return (
        <Modal.Backdrop
            isOpen
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>Access to “{name}”</Modal.Heading>
                    </Modal.Header>
                    <Modal.Body>
                        <VaultUses value={value} onChange={setValue} />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onPress={onClose} variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            isDisabled={!value || initialUse === value}
                            isPending={isPending}
                            onPress={() => {
                                if (value) {
                                    onSave(value);
                                }
                            }}
                        >
                            Save
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
