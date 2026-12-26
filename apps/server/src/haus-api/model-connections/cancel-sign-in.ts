import { modelSignInCancelResultSchema, modelSignInTargetInputSchema } from '@haus/api';
import { modelConnectionProcedure } from './procedure.ts';

export const cancelModelSignInProcedure = modelConnectionProcedure
    .input(modelSignInTargetInputSchema)
    .output(modelSignInCancelResultSchema)
    .mutation(({ ctx, input }) => ctx.modelConnections.signIns.cancel(ctx.member, input));
