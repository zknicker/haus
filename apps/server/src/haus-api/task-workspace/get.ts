import { taskWorkspaceInputSchema, taskWorkspaceViewSchema } from '@haus/api';
import { readTaskWorkspace } from '../../task-workspace/read-workspace.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const getTaskWorkspaceProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceInputSchema)
    .output(taskWorkspaceViewSchema)
    .query(
        async ({ ctx, input }) =>
            await readTaskWorkspace(ctx.hausDb, ctx.computerConnections, ctx.member, input)
    );
