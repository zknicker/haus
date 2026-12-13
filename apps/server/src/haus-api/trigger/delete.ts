import { triggerDeleteInputSchema, triggerDeleteResultSchema } from '@haus/api';
import { deleteOperatorTrigger } from '../../triggers/operator-triggers.ts';
import { triggerClock, triggerProcedure } from './procedure.ts';

export const deleteTriggerProcedure = triggerProcedure
    .input(triggerDeleteInputSchema)
    .output(triggerDeleteResultSchema)
    .mutation(async ({ ctx, input }) =>
        deleteOperatorTrigger(
            ctx.hausDb,
            ctx.member,
            { ...input, origin: ctx.requestOrigin },
            triggerClock
        )
    );
