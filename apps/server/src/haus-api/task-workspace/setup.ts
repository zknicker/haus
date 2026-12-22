import { taskWorkspaceDoneSchema, taskWorkspaceSetupInputSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { requireWorkspaceRunner } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const setUpTaskWorkspaceProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceSetupInputSchema)
    .output(taskWorkspaceDoneSchema)
    .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceRunner(ctx.hausDb, ctx.member, input);
        const { repository } = input;
        await askWorkspace(ctx.computerConnections, access, { kind: 'setup', repository });
        return { done: true };
    });
