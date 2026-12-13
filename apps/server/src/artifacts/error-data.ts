import type { ArtifactErrorData } from '@haus/api';
import { ArtifactError } from './storage.ts';

export function artifactErrorData(error: { cause?: unknown }) {
    const cause = error.cause;
    return {
        artifact:
            cause instanceof ArtifactError
                ? { code: cause.code, current: cause.current }
                : undefined,
    } satisfies {
        artifact: ArtifactErrorData | undefined;
    };
}
