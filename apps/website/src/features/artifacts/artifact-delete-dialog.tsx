import { driveDeletedRetentionDays } from '@haus/api';
import { AlertDialog, Button } from '@heroui/react';
import { useArtifactDelete } from '../../hooks/artifacts/use-artifact-delete.ts';

export interface ArtifactDeleteTarget {
    artifactId: string;
    filename: string;
}

export function ArtifactDeleteDialog({
    onClose,
    onDeleted,
    serverId,
    target,
}: {
    onClose: () => void;
    onDeleted?: () => void;
    serverId: string;
    target: ArtifactDeleteTarget | null;
}) {
    const remove = useArtifactDelete(serverId);
    const close = () => {
        remove.reset();
        onClose();
    };
    return (
        <AlertDialog.Backdrop
            isDismissable={!remove.isPending}
            isOpen={target !== null}
            onOpenChange={(open) => {
                if (!open) {
                    close();
                }
            }}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Delete “{target?.filename}”?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        <p>
                            Its links stop working until someone restores it from Recently deleted,
                            within {driveDeletedRetentionDays} days.
                        </p>
                        {remove.error ? (
                            <p className="text-danger" role="alert">
                                {remove.error}
                            </p>
                        ) : null}
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button isDisabled={remove.isPending} slot="close" variant="secondary">
                            Cancel
                        </Button>
                        <Button
                            isPending={remove.isPending}
                            onPress={async () => {
                                if (!target) {
                                    return;
                                }
                                try {
                                    await remove.remove(target.artifactId);
                                    onDeleted?.();
                                    close();
                                } catch {
                                    return;
                                }
                            }}
                            variant="danger"
                        >
                            Delete
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
