import { TRPCError } from '@trpc/server';
import { assertEvalCleanupAllowed } from './cleanup-eval-chats.ts';

export function assertDevTestRouteAllowed(
    requestHost: string | null,
    developmentAuthEnabled: boolean
) {
    if (!developmentAuthEnabled) {
        throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Dev test routes are available only in development.',
        });
    }
    assertEvalCleanupAllowed(requestHost, { nodeEnvironment: process.env.NODE_ENV });
}
