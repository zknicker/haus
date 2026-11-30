import { AlertDialog, Button } from '@heroui/react';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function RemoveCloneDialog({
    deviceName,
    error,
    isPending,
    onClose,
    onConfirm,
    open,
    repository,
}: {
    deviceName: string;
    error: string | null;
    isPending: boolean;
    onClose: () => void;
    onConfirm: () => void;
    open: boolean;
    repository: string;
}) {
    return (
        <AlertDialog
            isOpen={open}
            onOpenChange={(next) => {
                if (!(next || isPending)) {
                    onClose();
                }
            }}
        >
            <AlertDialog.Backdrop isDismissable>
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>
                                Remove the clone of {repository}?
                            </AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            Deletes the clone Haus made on {deviceName}. The next checkout there
                            clones it again.
                            <SettingsRowError>{error}</SettingsRowError>
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button isDisabled={isPending} slot="close" variant="secondary">
                                Cancel
                            </Button>
                            <Button isPending={isPending} onPress={onConfirm} variant="danger">
                                Remove clone
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
        </AlertDialog>
    );
}
