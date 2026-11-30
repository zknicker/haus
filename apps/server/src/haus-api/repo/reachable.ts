import { repoReachableInputSchema, repoReachableSchema } from '@haus/api';
import { repoFolderTrpcError } from '../../repos/repo-errors.ts';
import { readReachableRepos } from '../../repos/repo-reachable.ts';
import { memberProcedure } from '../server/procedure.ts';

export const reachableReposProcedure = memberProcedure
    .input(repoReachableInputSchema)
    .output(repoReachableSchema)
    .query(async ({ ctx, input }) => {
        try {
            return await readReachableRepos(
                ctx.hausDb,
                ctx.githubApp,
                ctx.member?.id ?? null,
                input
            );
        } catch (cause) {
            throw repoFolderTrpcError(cause);
        }
    });
