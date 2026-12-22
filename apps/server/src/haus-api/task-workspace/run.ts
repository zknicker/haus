import { taskWorkspaceRunInputSchema, taskWorkspaceRunResultSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { toRunViews } from '../../task-workspace/run-views.ts';
import { requireWorkspaceRunner } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const runTaskWorkspaceProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceRunInputSchema)
    .output(taskWorkspaceRunResultSchema)
    .mutation(async ({ ctx, input }) => {
        const access = await requireWorkspaceRunner(ctx.hausDb, ctx.member, input);
        const { commandId, repository } = input;
        const answer = await askWorkspace(ctx.computerConnections, access, {
            commandId,
            kind: 'run',
            repository,
        });
        const [run] = await toRunViews(ctx.hausDb, access, [answer.run]);
        if (!run) {
            throw new Error('The started run has no view.');
        }
        return { run };
    });
