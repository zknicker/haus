import { taskWorkspaceOutputResultSchema, taskWorkspaceRunRefInputSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { readWorkspaceAccess } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const taskWorkspaceOutputProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceRunRefInputSchema)
    .output(taskWorkspaceOutputResultSchema)
    .query(async ({ ctx, input }) => {
        const access = await readWorkspaceAccess(ctx.hausDb, ctx.member, input);
        const { runId } = input;
        const { text } = await askWorkspace(ctx.computerConnections, access, {
            kind: 'output',
            runId,
        });
        return { text };
    });
