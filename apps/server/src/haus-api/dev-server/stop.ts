import { devServerStopInputSchema } from '@haus/api';
import * as z from 'zod';
import { stopDevServer } from '../../dev-servers/stop-dev-server.ts';
import { devServerProcedure } from './procedure.ts';

export const stopDevServerProcedure = devServerProcedure
    .input(devServerStopInputSchema)
    .output(z.object({ stopped: z.literal(true) }).strict())
    .mutation(async ({ ctx, input }) => {
        await stopDevServer(ctx.hausDb, ctx.computerConnections, ctx.member, input);
        return { stopped: true };
    });
