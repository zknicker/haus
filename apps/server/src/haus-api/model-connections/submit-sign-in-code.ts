import { modelSignInCodeInputSchema, modelSignInSchema } from '@haus/api';
import { modelConnectionProcedure } from './procedure.ts';

export const submitModelSignInCodeProcedure = modelConnectionProcedure
    .input(modelSignInCodeInputSchema)
    .output(modelSignInSchema)
    .mutation(({ ctx, input }) => ctx.modelConnections.signIns.submitCode(ctx.member, input));
