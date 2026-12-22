import { driveDeletedRetentionDays } from '@haus/api';
import { AlertDialog, Button, toast } from '@heroui/react';
import { useArtifactDeleteMany } from '../../hooks/artifacts/use-artifact-delete-many.ts';
import type { BulkDeletePlan } from './library-bulk.ts';

export function ArtifactBulkDeleteDialog({
    onDeleted,
    onPlanChange,
    plan,
    serverId,
}: {
    onDeleted: () => void;
    onPlanChange: (plan: BulkDeletePlan | null) => void;
    plan: BulkDeletePlan | null;
    serverId: string;
}) {
    const { error, removeMany, reset } = useArtifactDeleteMany(serverId);
    const submit = async () => {
        if (!plan) {
            return;
        }
        onPlanChange(null);
        onDeleted();
        const outcome = await removeMany(plan.deletable.map((file) => file.artifact_id));
        if (!outcome.saved) {
            onPlanChange(plan);
            return;
        }
        const { forbidden } = outcome.answer;
        if (forbidden.length > 0) {
            toast.warning(`${forbidden.length} could not be deleted`, {
                description: 'Only their creator or an Owner or Admin can delete them.',
            });
        }
    };
    const count = plan?.deletable.length ?? 0;
    const files = count === 1 ? '1 file' : `${count} files`;
    const partial = plan !== null && plan.kept > 0;
    return (
        <AlertDialog.Backdrop
            isDismissable
            isOpen={plan !== null}
            onOpenChange={(open) => {
                if (!open) {
                    reset();
                    onPlanChange(null);
                }
            }}
        >
            <AlertDialog.Container size="sm">
                <AlertDialog.Dialog>
                    <AlertDialog.Header>
                        <AlertDialog.Icon status="danger" />
                        <AlertDialog.Heading>Delete {files}?</AlertDialog.Heading>
                    </AlertDialog.Header>
                    <AlertDialog.Body>
                        {partial && plan ? (
                            <p>
                                {count} of {plan.total} selected items can be deleted. The other{' '}
                                {plan.kept} stay: folders, and files only their creator or an Owner
                                or Admin can delete.
                            </p>
                        ) : null}
                        <p>
                            Its links stop working until someone restores it from Recently deleted,
                            within {driveDeletedRetentionDays} days.
                        </p>
                        {error ? (
                            <p className="text-danger" role="alert">
                                {error}
                            </p>
                        ) : null}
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
