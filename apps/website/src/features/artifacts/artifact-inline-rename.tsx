import { artifactPathBasename } from '@haus/api';
import { Input, toast } from '@heroui/react';
import * as React from 'react';
import { useArtifactActionsContext } from './artifact-actions-context.ts';
import { type ArtifactRenameTarget, renamedRowKey, selectRenameStem } from './artifact-rename.ts';
import { useArtifactRename } from './use-artifact-rename.ts';

export function ArtifactInlineRename({
    children,
    serverId,
    target,
}: {
    children: React.ReactNode;
    serverId: string;
    target: ArtifactRenameTarget;
}) {
    const { endRename, returnRename } = useArtifactActionsContext();
    const { candidate, change, name, rename, revert } = useArtifactRename(serverId, target, (to) =>
        returnRename(renamedRowKey(target, to), renamedRowKey(target, target.path))
    );
    const settled = React.useRef(false);

    function leave(isFocusElsewhere: boolean) {
        settled.current = true;
        revert();
        endRename(isFocusElsewhere ? null : renamedRowKey(target, target.path));
    }

    function commit(isFocusElsewhere: boolean) {
        if (settled.current) {
            return;
        }
        if (candidate.status === 'unchanged') {
            leave(isFocusElsewhere);
            return;
        }
        if (candidate.status === 'invalid') {
            toast.danger('Could not rename', { description: candidate.message });
            if (isFocusElsewhere) {
                leave(true);
            }
            return;
        }
        settled.current = true;
        const { to } = candidate;
        rename(to);
        endRename(isFocusElsewhere ? null : renamedRowKey(target, to));
    }

    const stop = (event: React.SyntheticEvent) => event.stopPropagation();
    return (
        <span className="artifact-rename">
            {children}
            <Input
                aria-label={`Rename ${artifactPathBasename(target.path)}`}
                autoFocus
                fullWidth
                onBlur={() => commit(true)}
                onChange={(event) => change(event.target.value)}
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
                        leave(false);
                    }
                }}
                onKeyUp={stop}
                onPointerDown={stop}
                onPointerUp={stop}
                value={name}
            />
        </span>
    );
}
