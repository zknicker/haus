import { pullRequestMergeInputSchema, pullRequestMergeResultSchema } from '@haus/api';
import { mergePullRequest } from '../../github/pull-request-merge.ts';
import { refreshPullRequestReadings } from '../../github/pull-request-refresh.ts';
import { githubProcedure } from '../github/procedure.ts';

export const merge = githubProcedure
    .input(pullRequestMergeInputSchema)
    .output(pullRequestMergeResultSchema)
    .mutation(async ({ ctx, input }) => {
        const { agentDelivery, githubApp: app, hausDb: db, postCommitWork } = ctx;
        const result = await mergePullRequest({ app, db }, ctx.member, input);
        if (app && result.kind === 'merged') {
            void postCommitWork.run('pull-request.refresh', () =>
                refreshPullRequestReadings(
                    {
                        app,
                        db,
                        delivery: agentDelivery,
                        wakeAgents: (wakes) => {
                            void postCommitWork.wakeAgents(agentDelivery, wakes);
                        },
                    },
                    { only: input }
                )
            );
        }
        return result;
    });
