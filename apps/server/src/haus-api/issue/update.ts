import { issueMutationResultSchema, issueUpdateInputSchema } from '@haus/api';
import { memberIssueActor } from '../../issues/issue-actor.ts';
import { updateWithTask } from '../../issues/update-with-task.ts';
import { commitIssueWrite, issueProcedure } from './procedure.ts';

export const updateIssueProcedure = issueProcedure
    .input(issueUpdateInputSchema)
    .output(issueMutationResultSchema)
    .mutation(async ({ ctx, input }) =>
        commitIssueWrite(
            ctx,
            await updateWithTask(
                ctx.hausDb,
                ctx.agentDelivery,
                { invocations: ctx.invocations, runner: ctx.runnerLink },
                memberIssueActor(ctx.member),
                input
            )
        )
    );
