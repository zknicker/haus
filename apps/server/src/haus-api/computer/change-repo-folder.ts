import {
    computerChangeRepoFolderInputSchema,
    computerChangeRepoFolderResultSchema,
} from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const changeRepoFolderProcedure = memberProcedure
    .input(computerChangeRepoFolderInputSchema)
    .output(computerChangeRepoFolderResultSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'computer.changeRepoFolder is not implemented yet.',
        });
    });
