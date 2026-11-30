import { computerRepoScanSchema, computerScanRepoFoldersInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const scanRepoFoldersProcedure = memberProcedure
    .input(computerScanRepoFoldersInputSchema)
    .output(computerRepoScanSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'computer.scanRepoFolders is not implemented yet.',
        });
    });
