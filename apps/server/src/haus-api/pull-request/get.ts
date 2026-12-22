import { pullRequestKeyInputSchema, pullRequestPageResultSchema } from '@haus/api';
import { readPullRequestPage } from '../../github/pull-request-page.ts';
import { githubProcedure } from '../github/procedure.ts';

export const get = githubProcedure
    .input(pullRequestKeyInputSchema)
    .output(pullRequestPageResultSchema)
    .query(({ ctx, input }) =>
        readPullRequestPage({ app: ctx.githubApp, db: ctx.hausDb }, ctx.member, input)
    );
