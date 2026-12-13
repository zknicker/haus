import { githubStartInstallInputSchema, githubStartInstallResultSchema } from '@haus/api';
import { githubInstallStates } from '../../github/install-state.ts';
import { requireGithubAdmin, requireGithubConnection } from '../../github/installation-access.ts';
import { githubProcedure, requireGithubApp } from './procedure.ts';

export const startInstall = githubProcedure
    .input(githubStartInstallInputSchema)
    .output(githubStartInstallResultSchema)
    .mutation(async ({ ctx, input }) => {
        const app = requireGithubApp(ctx.githubApp);
        await requireGithubAdmin(ctx.hausDb, ctx.member, input.serverId);
        await requireGithubConnection(ctx.hausDb, input);
        const state = githubInstallStates.create({
            connectionId: input.connectionId,
            serverId: input.serverId,
            userId: ctx.member?.id ?? '',
        });
        const url = new URL(
            `https://github.com/apps/${encodeURIComponent(app.config.slug)}/installations/new`
        );
        url.searchParams.set('state', state);
        return { url: url.toString() };
    });
