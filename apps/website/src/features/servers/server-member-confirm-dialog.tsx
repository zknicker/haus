import { AlertDialog, Button, InputGroup, Label, TextField } from '@heroui/react';
import * as React from 'react';

export interface PendingMemberChange {
    description: string;
    label: string;
    requiresSlug: boolean;
    run(confirmation: string): void;
}

export function ServerMemberConfirmDialog({
    onOpenChange,
    pending,
    slug,
}: {
    onOpenChange(open: boolean): void;
    pending: PendingMemberChange | null;
    slug: string;
}) {
    const [typed, setTyped] = React.useState('');
    const [confirming, setConfirming] = React.useState(pending);

    if (confirming !== pending) {
        setConfirming(pending);
        setTyped('');
    }

    if (!pending) {
        return null;
    }

    const canConfirm = !pending.requiresSlug || typed === slug;

    return (
        <AlertDialog isOpen onOpenChange={onOpenChange}>
            <AlertDialog.Backdrop isDismissable>
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>{pending.label}</AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            <div className="grid gap-4">
                                <p>{pending.description}</p>
                                {pending.requiresSlug ? (
                                    <TextField
                                        fullWidth
                                        onChange={setTyped}
                                        value={typed}
                                        variant="secondary"
                                    >
                                        <Label htmlFor="server-member-confirmation">
                                            Type the Server address to confirm
                                        </Label>
                                        <InputGroup fullWidth>
                                            <InputGroup.Prefix>/</InputGroup.Prefix>
                                            <InputGroup.Input
                                                autoComplete="off"
                                                id="server-member-confirmation"
                                                placeholder={slug}
                                            />
                                        </InputGroup>
                                    </TextField>
                                ) : null}
                            </div>
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button slot="close" variant="secondary">
                                Cancel
                            </Button>
                            <Button
                                isDisabled={!canConfirm}
                                onPress={() => pending.run(typed)}
                                variant="danger"
                            >
                                {pending.label}
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
        </AlertDialog>
    );
}
