import { driveDeletedRetentionDays } from '@haus/api';
import { AlertDialog, Button } from '@heroui/react';
import { useArtifactDeleteMany } from '../../hooks/artifacts/use-artifact-delete-many.ts';
import { useHeld } from '../../hooks/use-held.ts';
import type { BulkDeletePlan } from './library-bulk.ts';

export function ArtifactBulkDeleteDialog({
    onClose,
    onDeleted,
    plan,
    serverId,
}: {
    onClose: () => void;
    onDeleted: () => void;
    plan: BulkDeletePlan | null;
    serverId: string;
}) {
    const removeMany = useArtifactDeleteMany(serverId);
    const shown = useHeld(plan);
    const submit = () => {
        if (plan) {
            void removeMany(plan.deletable.map((file) => file.artifact_id));
            onClose();
            onDeleted();
        }
    };
    const count = shown?.deletable.length ?? 0;
    const files = count === 1 ? '1 file' : `${count} files`;
    return (
        <AlertDialog.Backdrop
            isDismissable
            isOpen={plan !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Delete {files}?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        {shown && shown.kept > 0 ? (
                            <p>
                                {count} of {shown.total} selected items can be deleted. The other{' '}
                                {shown.kept} stay: folders, and files only their creator or an Owner
                                or Admin can delete.
                            </p>
                        ) : null}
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
                            Delete {files}
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
