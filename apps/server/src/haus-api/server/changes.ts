import { realtimeChangesSchema, serverStreamInputSchema } from '@haus/api';
import { readRealtimeChanges } from '../../realtime/changes.ts';
import { requireServerMembership } from '../../servers/server-access.ts';
import { memberProcedure } from './procedure.ts';

export const serverChangesProcedure = memberProcedure
    .input(serverStreamInputSchema)
    .output(realtimeChangesSchema)
    .query(async ({ ctx, input }) => {
        await requireServerMembership(ctx.hausDb, ctx.member, input.serverId);
        return readRealtimeChanges(input.serverId);
    });
