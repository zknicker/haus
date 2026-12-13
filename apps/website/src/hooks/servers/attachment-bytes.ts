import { getAppSessionAccessToken } from '../../lib/app-auth.tsx';
import { getHausServerOrigin } from '../../lib/haus-server.tsx';

export class AttachmentFetchError extends Error {
    constructor(
        message: string,
        readonly retryable: boolean
    ) {
        super(message);
        this.name = 'AttachmentFetchError';
    }
}

export async function fetchAttachmentBlob({
    attachmentId,
    serverId,
    signal,
}: {
    attachmentId: string;
    serverId: string;
    signal?: AbortSignal;
}) {
    const token = getAppSessionAccessToken();
    if (!token) {
        throw new AttachmentFetchError('Sign in to download attachments.', true);
    }

    let response: Response;
    try {
        response = await fetch(
            new URL(`/attachments/${serverId}/${attachmentId}`, getHausServerOrigin()),
            {
                headers: { authorization: `Bearer ${token}` },
                signal,
            }
        );
    } catch (cause) {
        if (signal?.aborted) {
            throw cause;
        }
        throw new AttachmentFetchError('Could not reach the Server for that attachment.', true);
    }
    if (!response.ok) {
        throw new AttachmentFetchError(
            'Could not download that attachment.',
            response.status !== 404
        );
    }

    return response.blob();
}

export function isRetryableAttachmentError(error: unknown) {
    return error instanceof AttachmentFetchError && error.retryable;
}

export function saveAttachmentBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.download = filename;
    anchor.href = url;
    anchor.click();
    URL.revokeObjectURL(url);
}
