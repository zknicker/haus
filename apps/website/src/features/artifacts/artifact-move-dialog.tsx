import { artifactPathBasename, artifactPathKey, artifactPathParent } from '@haus/api';
import { Breadcrumbs, Button, Label, ListBox, Modal } from '@heroui/react';
import * as React from 'react';
import { useArtifactFolders } from '../../hooks/artifacts/use-artifact-folders.ts';
import {
    type ArtifactMoveItem,
    useArtifactMoveMany,
} from '../../hooks/artifacts/use-artifact-move-many.ts';
import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { useHeld } from '../../hooks/use-held.ts';
import { artifactFolderCrumbs } from './drive-folders.ts';
import {
    driveAcceptsFiles,
    driveAgentName,
    driveFolderLabel,
    driveFolderTiles,
    driveRootLabel,
} from './drive-places.ts';
import { bulkMovePaths } from './library-bulk.ts';

export type ArtifactMoveTarget = readonly ArtifactMoveItem[];

export function ArtifactMoveDialog({
    onClose,
    serverId,
    target,
}: {
    onClose: () => void;
    serverId: string;
    target: ArtifactMoveTarget | null;
}) {
    const shown = useHeld(target);
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={target !== null && target.length > 0}
            onOpenChange={(open) => !open && onClose()}
        >
            <Modal.Container size="sm">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    {shown && shown.length > 0 ? (
                        <MoveForm onClose={onClose} serverId={serverId} target={shown} />
                    ) : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function MoveForm({
    onClose,
    serverId,
    target,
}: {
    onClose: () => void;
    serverId: string;
    target: ArtifactMoveTarget;
}) {
    const [folder, setFolder] = React.useState(artifactPathParent(target[0]?.path ?? ''));
    const children = useArtifactFolders(serverId, folder);
    const agents = useAgentAppearances(serverId);
    const agentName = driveAgentName(agents);
    const moveMany = useArtifactMoveMany(serverId);
    const paths = target.map((item) => item.path);
    const moving = driveAcceptsFiles(folder) ? bulkMovePaths(paths, folder) : null;
    const selected = new Set(paths.map(artifactPathKey));
    const choices = children.folders
        ? driveFolderTiles(folder, children.folders, agents).filter(
              (entry) => !selected.has(artifactPathKey(entry.path))
          )
        : [];

    function submit() {
        if (!moving) {
            return;
        }
        const keys = new Set(moving.map(artifactPathKey));
        const items = target.filter((item) => keys.has(artifactPathKey(item.path)));
        moveMany(items, folder);
        onClose();
    }

    const [only] = target;
    return (
        <>
            <Modal.Header>
                <Modal.Heading>
                    {target.length === 1 && only
                        ? `Move “${artifactPathBasename(only.path)}”`
                        : `Move ${target.length} items`}
                </Modal.Heading>
            </Modal.Header>
            <Modal.Body className="flex flex-col gap-3">
                <nav aria-label="Destination folder">
                    <Breadcrumbs>
                        <Breadcrumbs.Item onPress={folder ? () => setFolder('') : undefined}>
                            {driveRootLabel}
                        </Breadcrumbs.Item>
                        {artifactFolderCrumbs(folder).map((crumb) => (
                            <Breadcrumbs.Item
                                key={crumb.path}
                                onPress={
                                    crumb.path === folder ? undefined : () => setFolder(crumb.path)
                                }
                            >
                                {driveFolderLabel(crumb.path, agentName)}
                            </Breadcrumbs.Item>
                        ))}
                    </Breadcrumbs>
                </nav>
                {children.folders && choices.length === 0 ? (
                    <p className="text-muted text-sm">No folders inside.</p>
                ) : (
                    <ListBox
                        aria-label="Folders"
                        items={choices.map((entry) => ({ ...entry, id: entry.path }))}
                        onAction={(key) => setFolder(String(key))}
                    >
                        {(entry) => (
                            <ListBox.Item id={entry.path} textValue={entry.name}>
                                <Label>{entry.name}</Label>
                            </ListBox.Item>
                        )}
                    </ListBox>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button slot="close" variant="secondary">
                    Cancel
                </Button>
                <Button isDisabled={moving === null} onPress={submit}>
                    Move here
                </Button>
            </Modal.Footer>
        </>
    );
}
