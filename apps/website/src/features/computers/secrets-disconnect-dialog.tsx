import { AlertDialog, Button } from '@heroui/react';

export function SecretsDisconnectDialog({
    computerName,
    vaultName,
    isOpen,
    isPending,
    onClose,
    onDisconnect,
    serviceAccountName,
}: {
    computerName: string;
    vaultName: string;
    isOpen: boolean;
    isPending: boolean;
    onClose: () => void;
    onDisconnect: () => void;
    serviceAccountName: string;
}) {
    return (
        <AlertDialog.Backdrop
            isDismissable
            isOpen={isOpen}
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Disconnect “{vaultName}”?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        <p>
                            Agents on {computerName} lose access to this vault. Existing website
                            sessions stay signed in. Haus can’t delete the service account, so
                            delete “{serviceAccountName}” on 1password.com under Developer → Service
                            Accounts.
                        </p>
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button isDisabled={isPending} slot="close" variant="secondary">
                            Cancel
                        </Button>
                        <Button isPending={isPending} onPress={onDisconnect} variant="danger">
                            Disconnect
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
