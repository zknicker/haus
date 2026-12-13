import type { ArtifactThumbnailResult } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import type { ArtifactActor } from './access.ts';
import { getArtifact } from './read.ts';
import { type ArtifactStorage, artifactThumbnailKey, requireArtifactStorage } from './storage.ts';
import type { ArtifactThumbnails } from './thumbnails.ts';

export async function artifactThumbnail(
    db: HausDatabase,
    actor: ArtifactActor,
    origin: string,
    storage: ArtifactStorage | null,
    thumbnails: ArtifactThumbnails | null,
    artifactId: string,
    revisionId: string
) {
    const store = requireArtifactStorage(storage);
    const { revision } = await getArtifact(db, actor, origin, artifactId, revisionId);
    if (!(thumbnails && (await thumbnails.ensure(revision)))) {
        return { status: 'none' } satisfies ArtifactThumbnailResult;
    }
    return {
        expires_at: new Date(Date.now() + 300_000).toISOString(),
        status: 'ready',
        thumbnail_url: store.downloadUrl(artifactThumbnailKey(revision.objectKey)),
    } satisfies ArtifactThumbnailResult;
}
