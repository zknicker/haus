import { repoAddInputSchema, repoAddResultSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const addRepoProcedure = memberProcedure
    .input(repoAddInputSchema)
    .output(repoAddResultSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'repo.add is not implemented yet.',
        });
    });
