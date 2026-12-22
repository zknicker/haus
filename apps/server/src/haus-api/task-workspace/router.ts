import { createRouter } from '../trpc.ts';
import { taskWorkspaceFilesProcedure } from './files.ts';
import { getTaskWorkspaceProcedure } from './get.ts';
import { onTaskWorkspaceChangedProcedure } from './on-changed.ts';
import { openTaskWorkspaceProcedure } from './open.ts';
import { taskWorkspaceOutputProcedure } from './output.ts';
import { runTaskWorkspaceProcedure } from './run.ts';
import { setUpTaskWorkspaceProcedure } from './setup.ts';
import { stopTaskWorkspaceProcedure } from './stop.ts';

export const taskWorkspaceRouter = createRouter({
    files: taskWorkspaceFilesProcedure,
    get: getTaskWorkspaceProcedure,
    onChanged: onTaskWorkspaceChangedProcedure,
    open: openTaskWorkspaceProcedure,
    output: taskWorkspaceOutputProcedure,
    run: runTaskWorkspaceProcedure,
    setup: setUpTaskWorkspaceProcedure,
    stop: stopTaskWorkspaceProcedure,
});
