import {
    type ArtifactMetadata,
    type ArtifactRevisionConflict,
    artifactPublishResultSchema,
    artifactRevisionConflictSchema,
} from '@haus/api';
import { getHausServerOrigin } from '../../lib/haus-server.tsx';

const contentTypePattern = /^[\w!#$&^_.+-]+\/[\w!#$&^_.+-]+$/u;

export const artifactUploadStallMs = 45_000;

export class ArtifactUploadCancelled extends Error {
    constructor() {
        super('Upload cancelled.');
    }
}

export class ArtifactRevisionConflictError extends Error {
    readonly conflict: ArtifactRevisionConflict;

    constructor(conflict: ArtifactRevisionConflict) {
        super(conflict.message);
        this.conflict = conflict;
    }
}

export function publishArtifactFile(input: {
    baseRevisionId?: string;
    file: Blob;
    onProgress: (sentBytes: number) => void;
    path: string;
    replace: boolean;
    serverId: string;
    signal?: AbortSignal;
    stallMs?: number;
    token: string;
}): Promise<ArtifactMetadata> {
    const url = new URL(
        `/artifacts/${encodeURIComponent(input.serverId)}/publish`,
        getHausServerOrigin()
    );
    url.searchParams.set('path', input.path);
    url.searchParams.set('request_id', `upl_${crypto.randomUUID()}`);
    if (input.replace) {
        url.searchParams.set('replace', 'true');
    }
    if (input.baseRevisionId) {
        url.searchParams.set('base_revision_id', input.baseRevisionId);
    }
    if (contentTypePattern.test(input.file.type)) {
        url.searchParams.set('content_type', input.file.type);
    }
    const stallMs = input.stallMs ?? artifactUploadStallMs;

    return new Promise((resolve, reject) => {
        if (input.signal?.aborted) {
            reject(new ArtifactUploadCancelled());
            return;
        }
        const request = new XMLHttpRequest();
        let stall: ReturnType<typeof setTimeout> | undefined;
        const settle = (finish: () => void) => {
            clearTimeout(stall);
            input.signal?.removeEventListener('abort', cancel);
            finish();
        };
        const fail = (error: Error) => {
            request.abort();
            settle(() => reject(error));
        };
        const watch = () => {
            clearTimeout(stall);
            stall = setTimeout(
                () =>
                    fail(
                        new Error(
                            `The upload stalled: nothing moved for ${Math.round(stallMs / 1000)} seconds.`
                        )
                    ),
                stallMs
            );
        };
        const cancel = () => fail(new ArtifactUploadCancelled());
        input.signal?.addEventListener('abort', cancel);
        request.open('PUT', url);
        request.setRequestHeader('authorization', `Bearer ${input.token}`);
        request.setRequestHeader('content-type', 'application/octet-stream');
        request.upload.onprogress = (event) => {
            watch();
            input.onProgress(event.loaded);
        };
        request.onerror = () =>
            settle(() => reject(new Error('The upload could not reach the Server.')));
        request.onload = () =>
            settle(() => {
                const body = parseJson(request.responseText);
                if (request.status >= 200 && request.status < 300) {
                    const result = artifactPublishResultSchema.safeParse(body);
                    if (result.success) {
                        resolve(result.data.artifact);
                        return;
                    }
                    reject(new Error('The Server returned an invalid upload response.'));
                    return;
                }
                const conflict = artifactRevisionConflictSchema.safeParse(body);
                if (request.status === 409 && conflict.success) {
                    reject(new ArtifactRevisionConflictError(conflict.data));
                    return;
                }
                reject(new Error(errorMessage(body) ?? `Upload failed (${request.status}).`));
            });
        watch();
        request.send(input.file);
    });
}

function parseJson(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function errorMessage(body: unknown): string | null {
    return typeof body === 'object' &&
        body !== null &&
        'message' in body &&
        typeof body.message === 'string'
        ? body.message
        : null;
}
