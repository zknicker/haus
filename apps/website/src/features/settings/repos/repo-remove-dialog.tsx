import { AlertDialog, Button } from '@heroui/react';
import { useRef } from 'react';
import { useRepoRemove } from '../../../hooks/repos/use-repo-remove.ts';
import { SettingsDialogSubject } from '../layout/settings-dialog-subject.tsx';
import { SettingsRowError } from '../layout/settings-text.tsx';

export function RepoRemoveDialog({
    onClose,
    repository,
    serverId,
}: {
    onClose: () => void;
    repository: string | null;
    serverId: string;
}) {
    const remove = useRepoRemove(serverId);
    const held = useRef(repository);
    if (repository) {
        held.current = repository;
    }
    const shown = repository ?? held.current ?? '';
    const close = () => {
        remove.reset();
        onClose();
    };

    return (
        <AlertDialog
            isOpen={repository !== null}
            onOpenChange={(open) => {
                if (!(open || remove.isPending)) {
                    close();
                }
            }}
        >
            <AlertDialog.Backdrop isDismissable>
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>Remove from Haus?</AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            <SettingsDialogSubject name={shown} />
                            Captains and Tasks can no longer check it out. Its folders stay on each
                            device.
                            <SettingsRowError>{remove.error?.message}</SettingsRowError>
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button isDisabled={remove.isPending} slot="close" variant="secondary">
                                Cancel
                            </Button>
                            <Button
                                isPending={remove.isPending}
                                onPress={() => {
                                    if (repository) {
                                        remove.mutate(
                                            { repository, serverId },
                                            { onSuccess: close }
                                        );
                                    }
                                }}
                                variant="danger"
                            >
                                Remove
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
        </AlertDialog>
    );
}
