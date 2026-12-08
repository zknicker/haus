import { type RealtimeRefusal, realtimeRefusalDataKey, realtimeRefusalSchema } from '@haus/api';

export type StreamEndClass = RealtimeRefusal | 'transient' | 'unauthorized';

export function classifyStreamError(error: unknown): StreamEndClass {
    const data = readErrorData(error);
    const refusal = realtimeRefusalSchema.safeParse(data?.[realtimeRefusalDataKey]);
    if (refusal.success) {
        return refusal.data;
    }
    return data?.code === 'UNAUTHORIZED' ? 'unauthorized' : 'transient';
}

function readErrorData(error: unknown): Record<string, unknown> | null {
    if (typeof error !== 'object' || error === null || !('data' in error)) {
        return null;
    }
    const { data } = error as { data: unknown };
    return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
}
