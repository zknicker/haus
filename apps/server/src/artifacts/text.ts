import { type ArtifactTextResult, artifactTextMaxBytes } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import type { ArtifactActor } from './access.ts';
import { getArtifact } from './read.ts';
import { type ArtifactStorage, requireArtifactStorage } from './storage.ts';

export async function readArtifactText(
    db: HausDatabase,
    actor: ArtifactActor,
    origin: string,
    storage: ArtifactStorage | null,
    artifactId: string,
    revisionId: string
): Promise<ArtifactTextResult> {
    const { metadata, objectKey } = await getArtifact(db, actor, origin, artifactId, revisionId);
    if (metadata.size_bytes > artifactTextMaxBytes) {
        return tooLarge;
    }
    const bytes = await requireArtifactStorage(storage).read(objectKey, artifactTextMaxBytes + 1);
    return artifactTextFromBytes(bytes);
}

export function artifactTextFromBytes(
    bytes: Uint8Array,
    bom: 'keep' | 'strip' = 'strip'
): ArtifactTextResult {
    if (bytes.byteLength > artifactTextMaxBytes) {
        return tooLarge;
    }
    if (bytes.includes(0)) {
        return { status: 'binary' };
    }
    try {
        const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: bom === 'keep' });
        return { status: 'text', text: decoder.decode(bytes) };
    } catch {
        return { status: 'binary' };
    }
}

const tooLarge = { limit_bytes: artifactTextMaxBytes, status: 'too_large' } as const;
