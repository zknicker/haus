import { idSchema } from '@haus/api';
import * as z from 'zod';
import { liveAccess } from '../../computer-use/live-access.ts';
import { requireServerMembership } from '../../servers/server-access.ts';
import { memberProcedure } from '../server/procedure.ts';

export const onLive = memberProcedure
    .input(z.object({ serverId: idSchema, agentId: idSchema }))
    .subscription(async function* ({ ctx, input, signal }) {
        await requireServerMembership(ctx.hausDb, ctx.member, input.serverId);
        for await (const target of ctx.computerConnections.screens.watch(
            input.serverId,
            input.agentId,
            signal
        )) {
            if (!target) {
                yield null;
                continue;
            }
            const { activity, computerId } = target;
            const allowed = await liveAccess(ctx.hausDb, ctx.member, {
                ...input,
                computerId,
                surface: activity.surface,
            });
            const host = ctx.computerConnections.appBrowsers.find(
                input.serverId,
                input.agentId,
                ctx.userId
            );
            const preview =
                host?.sessionId === ctx.sessionId && host.previewId === activity.invocationId;
            yield allowed
                ? {
                      ...allowed,
                      ...input,
                      ...(preview ? { preview: true } : {}),
                      surface: activity.surface,
                      phase: activity.phase,
                  }
                : null;
        }
    });
