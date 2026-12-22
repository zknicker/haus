import { taskWorkspaceDoneSchema, taskWorkspaceRunRefInputSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { requireWorkspaceWriter } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const stopTaskWorkspaceProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceRunRefInputSchema)
    .output(taskWorkspaceDoneSchema)
    .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceWriter(ctx.hausDb, ctx.member, input);
        const { runId } = input;
        await askWorkspace(ctx.computerConnections, access, { kind: 'stop', runId });
        return { done: true };
    });
