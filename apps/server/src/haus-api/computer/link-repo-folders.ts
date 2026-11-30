import { computerLinkRepoFoldersInputSchema, computerLinkRepoFoldersSchema } from '@haus/api';
import { linkRepoFoldersFromApp } from '../../repos/link-repo-folders.ts';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const linkRepoFoldersProcedure = memberProcedure
    .input(computerLinkRepoFoldersInputSchema)
    .output(computerLinkRepoFoldersSchema)
    .mutation(async ({ ctx, input }) => {
        try {
            return await linkRepoFoldersFromApp(
                ctx.hausDb,
                ctx.computerConnections,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
