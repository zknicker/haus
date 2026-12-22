import { driveDeletedRetentionDays } from '@haus/api';
import { AlertDialog, Button } from '@heroui/react';
import * as React from 'react';
import { useArtifactDelete } from '../../hooks/artifacts/use-artifact-delete.ts';

export interface ArtifactDeleteTarget {
    artifactId: string;
    filename: string;
    path: string;
}

export function ArtifactDeleteDialog({
    onDeleted,
    onTargetChange,
    serverId,
    target,
}: {
    onDeleted?: () => void;
    onTargetChange: (target: ArtifactDeleteTarget | null) => void;
    serverId: string;
    target: ArtifactDeleteTarget | null;
}) {
    const { error, remove, reset } = useArtifactDelete(serverId);
    const [isPending, startDelete] = React.useTransition();
    const submit = () => {
        if (!target) {
            return;
        }
        const removing = remove(target.artifactId);
        if (onDeleted) {
            startDelete(() => removing.then(onDeleted, () => undefined));
            return;
        }
        onTargetChange(null);
        removing.catch(() => onTargetChange(target));
    };
    return (
        <AlertDialog.Backdrop
            isDismissable={!isPending}
            isOpen={target !== null}
            onOpenChange={(open) => {
                if (!open) {
                    reset();
                    onTargetChange(null);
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
                        {error ? (
                            <p className="text-danger" role="alert">
                                {error}
                            </p>
                        ) : null}
                    </AlertDialog.Body>
                    <AlertDialog.Footer>
                        <Button isDisabled={isPending} slot="close" variant="secondary">
                            Cancel
                        </Button>
                        <Button isPending={isPending} onPress={submit} variant="danger">
                            Delete
                        </Button>
                    </AlertDialog.Footer>
                </AlertDialog.Dialog>
            </AlertDialog.Container>
        </AlertDialog.Backdrop>
    );
}
