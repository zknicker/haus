import { taskWorkspaceFilesInputSchema, taskWorkspaceFilesResultSchema } from '@haus/api';
import { askWorkspace } from '../../task-workspace/ask-workspace.ts';
import { readWorkspaceAccess } from '../../task-workspace/workspace-access.ts';
import { taskWorkspaceProcedure } from './procedure.ts';

export const taskWorkspaceFilesProcedure = taskWorkspaceProcedure
    .input(taskWorkspaceFilesInputSchema)
    .output(taskWorkspaceFilesResultSchema)
    .query(async ({ ctx, input }) => {
        const access = await readWorkspaceAccess(ctx.hausDb, ctx.member, input);
        const { query, repository } = input;
        const { paths } = await askWorkspace(ctx.computerConnections, access, {
            kind: 'files',
            query,
            repository,
        });
        return { paths };
    });
