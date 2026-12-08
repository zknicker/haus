import { type RealtimeRefusal, realtimeRefusalDataKey } from '@haus/api';
import { TRPCError } from '@trpc/server';

export class RealtimeRefusalError extends TRPCError {
    readonly refusal: RealtimeRefusal;

    constructor(refusal: RealtimeRefusal, message: string, cause?: unknown) {
        super({ cause, code: refusal === 'chat_missing' ? 'NOT_FOUND' : 'FORBIDDEN', message });
        this.name = 'RealtimeRefusalError';
        this.refusal = refusal;
    }
}

export function chatMissingError(message: string, cause?: unknown) {
    return new RealtimeRefusalError('chat_missing', message, cause);
}

export function membershipLostError(
    message = 'You are no longer a member of this Haus server.',
    cause?: unknown
) {
    return new RealtimeRefusalError('membership_lost', message, cause);
}

export function roleRequiredError(message: string) {
    return new RealtimeRefusalError('role_required', message);
}

export function realtimeRefusalData(error: unknown) {
    return {
        [realtimeRefusalDataKey]: error instanceof RealtimeRefusalError ? error.refusal : undefined,
    };
}
