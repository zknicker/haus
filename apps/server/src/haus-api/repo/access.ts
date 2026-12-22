import { repoAccessInputSchema, repoAccessSchema } from '@haus/api';
import { readRepoAccess } from '../../repos/repo-access.ts';
import { memberProcedure } from '../server/procedure.ts';

export const repoAccessProcedure = memberProcedure
    .input(repoAccessInputSchema)
    .output(repoAccessSchema)
    .query(
        async ({ ctx, input }) =>
            await readRepoAccess(ctx.hausDb, ctx.githubApp, ctx.member, input.serverId)
    );
