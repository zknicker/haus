import { type RealtimeRefusal, realtimeRefusalDataKey, realtimeRefusalSchema } from '@haus/api';

export type StreamEndClass = RealtimeRefusal | 'transient' | 'unauthorized';

export function classifyStreamError(error: unknown) {
    const data = readErrorData(error);
    const refusal = realtimeRefusalSchema.safeParse(data?.[realtimeRefusalDataKey]);
    if (refusal.success) {
        return refusal.data;
    }
    return (data?.code === 'UNAUTHORIZED' ? 'unauthorized' : 'transient') satisfies StreamEndClass;
}

function readErrorData(error: unknown) {
    if (typeof error !== 'object' || error === null || !('data' in error)) {
        return null;
    }
    const { data } = error as { data: unknown };
    return (
        typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null
    ) satisfies Record<string, unknown> | null;
}
