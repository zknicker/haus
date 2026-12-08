import type { ArtifactImageFacts } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    type ArtifactThumbnailState,
    artifactRevisionsTable as revisions,
} from '../postgres/schema.ts';
import { measureArtifactImage } from './image-facts.ts';
import { type ArtifactStorage, artifactThumbnailKey } from './storage.ts';
import {
    artifactThumbnailSourceMaxBytes,
    isThumbnailSource,
    renderArtifactThumbnail,
} from './thumbnail-render.ts';

export interface ThumbnailRevision {
    byteSize: number;
    contentType: string;
    id: string;
    imageWidth?: number | null;
    objectKey: string;
    thumbnailState: ArtifactThumbnailState | null;
}

export interface ArtifactThumbnailsOptions {
    concurrency?: number;
    logFailure(revisionId: string, reason: 'decode' | 'record' | 'storage', cause: unknown): void;
    measure?: (source: Uint8Array) => Promise<ArtifactImageFacts>;
    render?: (source: Uint8Array) => Promise<Uint8Array>;
}

export class ArtifactThumbnails {
    readonly #db: HausDatabase;
    readonly #storage: ArtifactStorage;
    readonly #options: ArtifactThumbnailsOptions;
    readonly #inFlight = new Map<string, Promise<boolean>>();
    readonly #measured = new Set<string>();
    readonly #waiting: (() => void)[] = [];
    #running = 0;
    #closed = false;

    constructor(db: HausDatabase, storage: ArtifactStorage, options: ArtifactThumbnailsOptions) {
        this.#db = db;
        this.#storage = storage;
        this.#options = options;
    }

    ensure(revision: ThumbnailRevision): Promise<boolean> {
        if (revision.thumbnailState) {
            if (revision.thumbnailState === 'ready' && revision.imageWidth === null) {
                void this.#measureOnce(revision);
            }
            return Promise.resolve(revision.thumbnailState === 'ready');
        }
        if (this.#closed || !isThumbnailSource(revision.contentType)) {
            return Promise.resolve(false);
        }
        let pending = this.#inFlight.get(revision.id);
        if (!pending) {
            pending = this.#queued(() => this.#generate(revision))
                .catch((cause: unknown) => {
                    this.#options.logFailure(revision.id, 'record', cause);
                    return false;
                })
                .finally(() => {
                    this.#inFlight.delete(revision.id);
                });
            this.#inFlight.set(revision.id, pending);
        }
        return pending;
    }

    async close() {
        this.#closed = true;
        await Promise.allSettled(this.#inFlight.values());
    }

    async #generate(revision: ThumbnailRevision): Promise<boolean> {
        if (this.#closed) {
            return false;
        }
        if (revision.byteSize > artifactThumbnailSourceMaxBytes) {
            await this.#mark(revision.id, 'failed');
            return false;
        }
        let source: Uint8Array;
        try {
            source = await this.#storage.read(revision.objectKey, revision.byteSize);
        } catch (cause) {
            this.#options.logFailure(revision.id, 'storage', cause);
            return false;
        }
        let thumbnail: Uint8Array;
        try {
            thumbnail = await (this.#options.render ?? renderArtifactThumbnail)(source);
        } catch (cause) {
            this.#options.logFailure(revision.id, 'decode', cause);
            await this.#mark(revision.id, 'failed');
            return false;
        }
        const key = artifactThumbnailKey(revision.objectKey);
        const facts = await this.#facts(revision.id, source);
        try {
            await this.#storage.upload(key, chunks(thumbnail), 'image/webp');
            if (await this.#mark(revision.id, 'ready', facts)) {
                return true;
            }
            await this.#storage.delete(key);
        } catch (cause) {
            this.#options.logFailure(revision.id, 'storage', cause);
        }
        return false;
    }

    #measureOnce(revision: ThumbnailRevision) {
        if (this.#closed || this.#inFlight.has(revision.id) || this.#measured.has(revision.id)) {
            return;
        }
        this.#measured.add(revision.id);
        const pending = this.#queued(async () => {
            if (this.#closed || revision.byteSize > artifactThumbnailSourceMaxBytes) {
                return false;
            }
            const source = await this.#storage.read(revision.objectKey, revision.byteSize);
            const facts = await this.#facts(revision.id, source);
            if (facts) {
                await this.#db
                    .update(revisions)
                    .set(factColumns(facts))
                    .where(and(eq(revisions.id, revision.id), eq(revisions.state, 'ready')));
            }
            return true;
        })
            .catch((cause: unknown) => {
                this.#options.logFailure(revision.id, 'storage', cause);
                return false;
            })
            .finally(() => {
                this.#inFlight.delete(revision.id);
            });
        this.#inFlight.set(revision.id, pending);
    }

    async #facts(revisionId: string, source: Uint8Array): Promise<ArtifactImageFacts | null> {
        try {
            return await (this.#options.measure ?? measureArtifactImage)(source);
        } catch (cause) {
            this.#options.logFailure(revisionId, 'decode', cause);
            return null;
        }
    }

    async #mark(
        revisionId: string,
        state: ArtifactThumbnailState,
        facts: ArtifactImageFacts | null = null
    ) {
        const updated = await this.#db
            .update(revisions)
            .set({ thumbnailState: state, ...(facts ? factColumns(facts) : {}) })
            .where(and(eq(revisions.id, revisionId), eq(revisions.state, 'ready')))
            .returning({ id: revisions.id });
        return updated.length > 0;
    }

    async #queued<T>(work: () => Promise<T>): Promise<T> {
        if (this.#running >= (this.#options.concurrency ?? 2)) {
            await new Promise<void>((resolve) => this.#waiting.push(resolve));
        } else {
            this.#running += 1;
        }
        try {
            return await work();
        } finally {
            const next = this.#waiting.shift();
            if (next) {
                next();
            } else {
                this.#running -= 1;
            }
        }
    }
}

async function* chunks(bytes: Uint8Array) {
    yield bytes;
}

function factColumns(facts: ArtifactImageFacts) {
    return { imageDpi: facts.dpi, imageHeight: facts.height, imageWidth: facts.width };
}
