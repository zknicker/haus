import { taskWorkspaceDoneSchema, taskWorkspaceOpenInputSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { requireWorkspaceOpener } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const openTaskWorkspaceProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceOpenInputSchema)
    .output(taskWorkspaceDoneSchema)
    .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceOpener(ctx.hausDb, ctx.member, input);
        const { app, repository } = input;
        await askWorkspace(ctx.computerConnections, access, { app, kind: 'open', repository });
        return { done: true };
    });
