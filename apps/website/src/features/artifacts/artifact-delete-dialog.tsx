import { driveDeletedRetentionDays } from '@haus/api';
import { AlertDialog, Button } from '@heroui/react';
import { useArtifactDelete } from '../../hooks/artifacts/use-artifact-delete.ts';
import { useHeld } from '../../hooks/use-held.ts';

export interface ArtifactDeleteTarget {
    artifactId: string;
    filename: string;
    path: string;
}

export function ArtifactDeleteDialog({
    onClose,
    onDeleted,
    serverId,
    target,
}: {
    onClose: () => void;
    onDeleted?: (target: ArtifactDeleteTarget) => void;
    serverId: string;
    target: ArtifactDeleteTarget | null;
}) {
    const remove = useArtifactDelete(serverId);
    const shown = useHeld(target);
    const submit = () => {
        if (target) {
            remove(target.artifactId);
            onClose();
            onDeleted?.(target);
        }
    };
    return (
        <AlertDialog.Backdrop
            isDismissable
            isOpen={target !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Delete “{shown?.filename}”?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        <p>
                            Its links stop working until someone restores it from Recently deleted,
                            within {driveDeletedRetentionDays} days.
                        </p>
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button slot="close" variant="secondary">
                            Cancel
                        </Button>
                        <Button onPress={submit} variant="danger">
                            Delete
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
