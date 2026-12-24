import { devServersInputSchema, devServersViewSchema } from '@haus/api';
import { readDevServerAccess } from '../../dev-servers/dev-server-access.ts';
import { devServerProcedure } from './procedure.ts';

export const listDevServersProcedure = devServerProcedure
    .input(devServersInputSchema)
    .output(devServersViewSchema)
    .query(async ({ ctx, input }) => {
        const { agentId, canOpen, computerId } = await readDevServerAccess(
            ctx.hausDb,
            ctx.member,
            input
        );
        const { devServers } = ctx.computerConnections;
        return {
            canOpen,
            computerId,
            ports: computerId && agentId ? [...devServers.ports(computerId, agentId)] : [],
        };
    });
