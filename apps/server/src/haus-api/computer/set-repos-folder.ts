import { computerReposFolderResultSchema, computerSetReposFolderInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const setReposFolderProcedure = memberProcedure
    .input(computerSetReposFolderInputSchema)
    .output(computerReposFolderResultSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'computer.setReposFolder is not implemented yet.',
        });
    });
