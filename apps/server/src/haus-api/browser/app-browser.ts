import { idSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import * as z from 'zod';
import { agentsTable, browserRoutesTable, computersTable } from '../../postgres/schema.ts';
import { requireMemberAgent } from '../../server-agents/agent-delivery-control.ts';
import { browserProfile } from '../../server-browser/app-browsers.ts';
import { browserRoute } from '../../server-browser/browser-target.ts';
import { requireServerMembership } from '../../servers/server-access.ts';
import { memberProcedure } from '../server/procedure.ts';

const subject = z.object({ agentId: idSchema, serverId: idSchema });
const domain = z
    .string()
    .trim()
    .toLowerCase()
    .max(253)
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u);
export const hostBrowser = memberProcedure.input(subject).subscription(async function* ({
    ctx,
    input,
    signal,
}) {
    do {
        await requireMemberAgent(ctx.hausDb, ctx.member, input);
        const rule = await browserRoute(ctx.hausDb, input.serverId);
        const refresh = yield* ctx.computerConnections.appBrowsers.share(
            {
                ...input,
                userId: ctx.userId,
                sessionId: ctx.sessionId,
                domains: rule?.domains ?? [],
            },
            signal
        );
        if (!refresh) {
            return;
        }
    } while (!signal?.aborted);
});
export const answerBrowser = memberProcedure
    .input(
        z
            .object({
                browserId: idSchema,
                invocationId: idSchema,
                outcome: z.enum(['completed', 'failed', 'cancelled']),
                text: z.string().max(20000),
            })
            .strict()
    )
    .mutation(({ ctx, input }) => ctx.computerConnections.appBrowsers.reply(input, ctx.sessionId));
const scope = z.strictObject({ serverId: idSchema });

export const profiles = memberProcedure.input(scope).query(async ({ ctx, input }) => {
    const { serverId } = input;
    await requireServerMembership(ctx.hausDb, ctx.member, serverId);
    const agents = await ctx.hausDb
        .select({ agentId: agentsTable.id })
        .from(agentsTable)
        .where(eq(agentsTable.serverId, serverId));
    return agents.map(({ agentId }) => browserProfile({ agentId, userId: ctx.userId, serverId }));
});

export const readRoute = memberProcedure.input(scope).query(async ({ ctx, input }) => {
    await requireServerMembership(ctx.hausDb, ctx.member, input.serverId);
    return browserRoute(ctx.hausDb, input.serverId);
});
export const saveRoute = memberProcedure
    .input(
        scope.extend({
            rule: z
                .object({ domains: z.array(domain).min(1).max(100), computerId: idSchema })
                .nullable(),
        })
    )
    .mutation(async ({ ctx, input }) => {
        const { serverId, rule } = input;
        const { role } = await requireServerMembership(ctx.hausDb, ctx.member, serverId);
        if (role !== 'admin' && role !== 'owner') {
            throw new TRPCError({ code: 'FORBIDDEN' });
        }
        if (rule) {
            const [device] = await ctx.hausDb
                .select({ id: computersTable.id })
                .from(computersTable)
                .where(
                    and(
                        eq(computersTable.serverId, serverId),
                        eq(computersTable.id, rule.computerId)
                    )
                );
            if (!device) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Device not found on this Server.',
                });
            }
            await ctx.hausDb
                .insert(browserRoutesTable)
                .values({ serverId, ...rule })
                .onConflictDoUpdate({ target: browserRoutesTable.serverId, set: rule });
        } else {
            await ctx.hausDb
                .delete(browserRoutesTable)
                .where(eq(browserRoutesTable.serverId, serverId));
        }
        ctx.computerConnections.appBrowsers.revoke(serverId);
        return browserRoute(ctx.hausDb, serverId);
    });
