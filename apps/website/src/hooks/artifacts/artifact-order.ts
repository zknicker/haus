import type { ArtifactListInput, ArtifactRecord } from '@haus/api';

const natural = new Intl.Collator('und', { numeric: true });

export function artifactOrder({
    direction,
    order = 'updated',
}: Partial<Pick<ArtifactListInput, 'direction' | 'order'>>) {
    const descending = (direction ?? (order === 'updated' ? 'desc' : 'asc')) === 'desc';
    const compare = {
        kind: compareKind,
        name: compareName,
        path: comparePath,
        size: (a: ArtifactRecord, b: ArtifactRecord) => a.size_bytes - b.size_bytes,
        updated: (a: ArtifactRecord, b: ArtifactRecord) => compareText(a.updated_at, b.updated_at),
    }[order];
    return (a: ArtifactRecord, b: ArtifactRecord) =>
        (descending && order !== 'path' ? compare(b, a) : compare(a, b)) || compareName(a, b);
}

function compareName(a: ArtifactRecord, b: ArtifactRecord) {
    return natural.compare(a.filename, b.filename) || compareText(a.artifact_id, b.artifact_id);
}

function compareKind(a: ArtifactRecord, b: ArtifactRecord) {
    return compareText(a.content_type.toLowerCase(), b.content_type.toLowerCase());
}

function comparePath(a: ArtifactRecord, b: ArtifactRecord) {
    return compareText(a.path.toLowerCase(), b.path.toLowerCase());
}

function compareText(a: string, b: string) {
    return a < b ? -1 : Number(a > b);
}
