import { TRPCError } from '@trpc/server';
import { ChatLaneRefusalError } from '../../chats/chat-lane-errors.ts';
import type { TriggerAuthoringServices } from '../../triggers/operator-triggers.ts';
import {
    TriggerAccessDeniedError,
    TriggerNotFoundError,
    TriggerRefusedError,
    TriggerRequestRefusedError,
} from '../../triggers/trigger-model.ts';
import type { HausContext } from '../context.ts';
import { memberProcedure } from '../server/procedure.ts';

export const triggerProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();
    if (result.ok) {
        return result;
    }
    const { cause } = result.error;
    if (cause instanceof TriggerAccessDeniedError || cause instanceof ChatLaneRefusalError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }
    if (cause instanceof TriggerNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }
    if (cause instanceof TriggerRefusedError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof TriggerRequestRefusedError) {
        throw new TRPCError({ cause, code: 'BAD_REQUEST', message: cause.message });
    }
    throw result.error;
});

export const triggerClock = { now: () => new Date() };

export function triggerAuthoring(ctx: Pick<HausContext, 'githubApp'>) {
    return { githubTransport: ctx.githubApp?.transport ?? {} } satisfies TriggerAuthoringServices;
}
