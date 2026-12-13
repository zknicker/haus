import { membershipLostError } from '../../realtime/refusal.ts';
import { ServerAccessDeniedError, ServerNotFoundError } from '../../servers/server-access.ts';

export function toMembershipLossError(cause: unknown) {
    if (cause instanceof ServerAccessDeniedError || cause instanceof ServerNotFoundError) {
        return membershipLostError(cause.message, cause);
    }

    return null;
}
