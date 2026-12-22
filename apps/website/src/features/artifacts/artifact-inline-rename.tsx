import { artifactPathBasename } from '@haus/api';
import { Input, toast } from '@heroui/react';
import { notifyManager } from '@tanstack/react-query';
import * as React from 'react';
import { artifactMoveMessage, useArtifactMove } from '../../hooks/artifacts/use-artifact-move.ts';
import {
    type ArtifactRenameTarget,
    renameCandidate,
    renameMove,
    selectRenameStem,
} from './artifact-rename.ts';

export function ArtifactInlineRename({
    onDone,
    serverId,
    target,
}: {
    onDone: () => void;
    serverId: string;
    target: ArtifactRenameTarget;
}) {
    const { move } = useArtifactMove(serverId);
    const [name, setName] = React.useState(artifactPathBasename(target.path));
    const settled = React.useRef(false);

    function commit(leaving: boolean) {
        if (settled.current) {
            return;
        }
        const candidate = renameCandidate(target, name);
        if (candidate.status === 'unchanged') {
            settled.current = true;
            onDone();
            return;
        }
        if (candidate.status === 'invalid') {
            toast.danger('Could not rename', { description: candidate.message });
            if (leaving) {
                settled.current = true;
                onDone();
            }
            return;
        }
        settled.current = true;
        move(renameMove(target, candidate.to)).catch((error: unknown) =>
            toast.danger('Could not rename', { description: artifactMoveMessage(error) })
        );
        notifyManager.schedule(onDone);
    }

    const stop = (event: React.SyntheticEvent) => event.stopPropagation();
    return (
        <Input
            aria-label={`Rename ${artifactPathBasename(target.path)}`}
            autoFocus
            fullWidth
            onBlur={() => commit(true)}
            onChange={(event) => setName(event.target.value)}
            onClick={stop}
            onDoubleClick={stop}
            onFocus={(event) => selectRenameStem(event.currentTarget, target.kind)}
            onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                    event.preventDefault();
                    commit(false);
                } else if (event.key === 'Escape') {
                    event.preventDefault();
                    settled.current = true;
                    onDone();
                }
            }}
            onKeyUp={stop}
            onPointerDown={stop}
            onPointerUp={stop}
            value={name}
        />
    );
}
