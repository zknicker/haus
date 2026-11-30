import { type ComputerRepos, computerReposInputSchema, computerReposSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { readRepoFolderAccess } from '../../repos/repo-folder-access.ts';
import { readComputerRepoFolders } from '../../repos/repo-folder-read.ts';
import { memberProcedure } from '../server/procedure.ts';

export const computerReposProcedure = memberProcedure
    .input(computerReposInputSchema)
    .output(computerReposSchema)
    .query(async ({ ctx, input }) => {
        try {
            const access = await readRepoFolderAccess(ctx.hausDb, ctx.member?.id ?? null, input);
            return {
                canEdit: access.canAdd,
                canRemove: access.canRemove,
                folders: await readComputerRepoFolders(ctx.hausDb, input),
                reposFolder: { kind: 'default', path: null },
            } satisfies ComputerRepos;
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
