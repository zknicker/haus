import { issueActivityInputSchema, issueActivitySchema } from '@haus/api';
import { listIssueActivity } from '../../issues/issue-activity.ts';
import { memberIssueActor } from '../../issues/issue-actor.ts';
import { issueProcedure } from './procedure.ts';

export const issueActivityProcedure = issueProcedure
    .input(issueActivityInputSchema)
    .output(issueActivitySchema.array())
    .query(({ ctx, input }) =>
        listIssueActivity(ctx.hausDb, memberIssueActor(ctx.member), input.serverId)
    );
