import { githubRepositoriesInputSchema, githubRepositoriesSchema } from '@haus/api';
import {
    requireGithubAdmin,
    requireLiveGithubInstallation,
} from '../../github/installation-access.ts';
import { readGithubPickerRepositories } from '../../github/repository-access.ts';
import { githubClock, githubProcedure, requireGithubApp } from './procedure.ts';

export const repositories = githubProcedure
    .input(githubRepositoriesInputSchema)
    .output(githubRepositoriesSchema)
    .query(async ({ ctx, input }) => {
        const app = requireGithubApp(ctx.githubApp);
        await requireGithubAdmin(ctx.hausDb, ctx.member, input.serverId);
        const installation = await requireLiveGithubInstallation(ctx.hausDb, input);
        return await readGithubPickerRepositories(
            { clock: githubClock, db: ctx.hausDb, transport: app.transport },
            installation,
            input.query
        );
    });
