import { repoRemoveInputSchema, repoRemoveResultSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const removeRepoProcedure = memberProcedure
    .input(repoRemoveInputSchema)
    .output(repoRemoveResultSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'repo.remove is not implemented yet.',
        });
    });
