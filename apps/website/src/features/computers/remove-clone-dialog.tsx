import { AlertDialog, Button } from '@heroui/react';
import { SettingsDialogSubject } from '../settings/layout/settings-dialog-subject.tsx';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function RemoveCloneDialog({
    deviceName,
    error,
    isPending,
    onClose,
    onConfirm,
    open,
    path,
    repository,
}: {
    deviceName: string;
    error: string | null;
    isPending: boolean;
    onClose: () => void;
    onConfirm: () => void;
    open: boolean;
    path: string;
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
                <AlertDialog.Container size="md">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>Remove clone?</AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            <SettingsDialogSubject name={repository} path={path} />
                            Deletes this folder from {deviceName}. Haus clones it again when a
                            checkout needs it.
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
