import { artifactPathParent, parseArtifactPath } from '@haus/api';

export type ArtifactRenameTarget =
    | { artifactId: string; kind: 'file'; path: string; revisionId: string }
    | { kind: 'folder'; path: string };

export type RenameCandidate =
    | { status: 'invalid'; message: string }
    | { status: 'unchanged' }
    | { status: 'ready'; to: string };

export function renameCandidate(target: ArtifactRenameTarget, name: string) {
    const trimmed = name.trim();
    if (trimmed === '') {
        return { status: 'unchanged' } satisfies RenameCandidate;
    }
    if (trimmed.includes('/')) {
        return {
            message: 'A name cannot contain "/".',
            status: 'invalid',
        } satisfies RenameCandidate;
    }
    const parent = artifactPathParent(target.path);
    const next = parseArtifactPath(parent ? `${parent}/${trimmed}` : trimmed);
    if (!next.ok) {
        return { message: next.message, status: 'invalid' } satisfies RenameCandidate;
    }
    return (
        next.path === target.path ? { status: 'unchanged' } : { status: 'ready', to: next.path }
    ) satisfies RenameCandidate;
}

export function renamedRowKey(target: ArtifactRenameTarget, to: string) {
    return target.kind === 'file' ? target.artifactId : to;
}

export function renameMove(target: ArtifactRenameTarget, to: string) {
    return {
        from: target.path,
        to,
        ...(target.kind === 'file' ? { base_revision_id: target.revisionId } : {}),
    };
}

export function selectRenameStem(input: HTMLInputElement, kind: ArtifactRenameTarget['kind']) {
    const dot = input.value.lastIndexOf('.');
    input.setSelectionRange(0, kind === 'file' && dot > 0 ? dot : input.value.length);
}
