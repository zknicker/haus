import { triggerCreateInputSchema, triggerCreateResultSchema } from '@haus/api';
import { createOperatorTrigger } from '../../triggers/operator-trigger-create.ts';
import { triggerAuthoring, triggerClock, triggerProcedure } from './procedure.ts';

export const createTriggerProcedure = triggerProcedure
    .input(triggerCreateInputSchema)
    .output(triggerCreateResultSchema)
    .mutation(async ({ ctx, input }) =>
        createOperatorTrigger(
            ctx.hausDb,
            ctx.member,
            { ...input, origin: ctx.requestOrigin },
            triggerClock,
            triggerAuthoring(ctx)
        )
    );
