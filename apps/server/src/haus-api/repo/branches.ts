import { repoBranchesInputSchema, repoBranchesSchema } from '@haus/api';
import { listRepoBranches } from '../../github/repo-branches.ts';
import { memberProcedure } from '../server/procedure.ts';

export const repoBranchesProcedure = memberProcedure
    .input(repoBranchesInputSchema)
    .output(repoBranchesSchema)
    .query(
        async ({ ctx, input }) =>
            await listRepoBranches(ctx.hausDb, ctx.githubApp, ctx.member, input)
    );
