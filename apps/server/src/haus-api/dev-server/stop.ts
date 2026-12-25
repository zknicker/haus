import { devServerStopInputSchema } from '@haus/api';
import * as z from 'zod';
import { stopDevServer } from '../../dev-servers/stop-dev-server.ts';
import { taskComputerProcedure } from '../task-computer-procedure.ts';

export const stopDevServerProcedure = taskComputerProcedure
    .input(devServerStopInputSchema)
    .output(z.object({ stopped: z.literal(true) }).strict())
    .mutation(async ({ ctx, input }) => {
        await stopDevServer(ctx.hausDb, ctx.computerConnections, ctx.member, input);
        return { stopped: true };
    });
