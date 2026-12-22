import { artifactPathBasename, artifactPathKey } from '@haus/api';
import { useArtifactMove } from '../../hooks/artifacts/use-artifact-move.ts';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { type ArtifactRenameTarget, renameCandidate, renameMove } from './artifact-rename.ts';

export function useArtifactRename(
    serverId: string,
    target: ArtifactRenameTarget,
    onRefused?: (to: string) => void
) {
    const move = useArtifactMove(serverId);
    const name = useFieldDraft(
        `server:${serverId}:file:${artifactPathKey(target.path)}:rename`,
        artifactPathBasename(target.path)
    );
    return {
        candidate: renameCandidate(target, name.value),
        change: name.change,
        name: name.value,
        rename: (to: string) =>
            void name.commit(name.value, async () => {
                try {
                    await move(renameMove(target, to));
                } catch (error) {
                    onRefused?.(to);
                    throw error;
                }
            }),
        revert: name.revert,
    };
}
