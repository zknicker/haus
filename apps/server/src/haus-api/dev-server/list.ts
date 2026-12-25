import { devServersInputSchema, devServersViewSchema } from '@haus/api';
import { readTaskComputer } from '../../computers/task-computer.ts';
import { taskComputerProcedure } from '../task-computer-procedure.ts';

export const listDevServersProcedure = taskComputerProcedure
    .input(devServersInputSchema)
    .output(devServersViewSchema)
    .query(async ({ ctx, input }) => {
        const { agentId, canOpen, computerId } = await readTaskComputer(
            ctx.hausDb,
            ctx.member,
            input
        );
        const { devServers } = ctx.computerConnections;
        return {
            canOpen,
            computerId,
            ports:
                computerId && agentId
                    ? devServers.of(computerId, agentId).map(({ port }) => port)
                    : [],
        };
    });
