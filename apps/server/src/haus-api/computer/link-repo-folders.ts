import { computerLinkRepoFoldersInputSchema, computerLinkRepoFoldersSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { memberProcedure } from '../server/procedure.ts';

export const linkRepoFoldersProcedure = memberProcedure
    .input(computerLinkRepoFoldersInputSchema)
    .output(computerLinkRepoFoldersSchema)
    .mutation(() => {
        throw new TRPCError({
            code: 'NOT_IMPLEMENTED',
            message: 'computer.linkRepoFolders is not implemented yet.',
        });
    });
