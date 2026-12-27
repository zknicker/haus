import { idSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import * as z from 'zod';
import { isAgentAllowedOn } from '../../computer-access/agent-access.ts';
import { browserRoutesTable } from '../../postgres/schema.ts';
import { requireMemberAgent } from '../../server-agents/agent-delivery-control.ts';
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
        const rule = await browserRoute(ctx.hausDb, input);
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
export const readRoute = memberProcedure.input(subject).query(async ({ ctx, input }) => {
    await requireMemberAgent(ctx.hausDb, ctx.member, input);
    return browserRoute(ctx.hausDb, input);
});
export const saveRoute = memberProcedure
    .input(
        subject.extend({
            rule: z
                .object({ domains: z.array(domain).min(1).max(100), computerId: idSchema })
                .nullable(),
        })
    )
    .mutation(async ({ ctx, input }) => {
        const { serverId, agentId, rule } = input;
        const { role } = await requireServerMembership(ctx.hausDb, ctx.member, serverId);
        if (role !== 'admin' && role !== 'owner') {
            throw new TRPCError({ code: 'FORBIDDEN' });
        }
        await requireMemberAgent(ctx.hausDb, ctx.member, input);
        if (rule) {
            if (
                !(await isAgentAllowedOn(ctx.hausDb, {
                    agentId,
                    serverId,
                    computerId: rule.computerId,
                }))
            ) {
                throw new TRPCError({
                    code: 'FORBIDDEN',
                    message: 'Choose a device this Agent can access.',
                });
            }
            await ctx.hausDb
                .insert(browserRoutesTable)
                .values({ serverId, agentId, ...rule })
                .onConflictDoUpdate({ target: browserRoutesTable.agentId, set: rule });
        } else {
            await ctx.hausDb
                .delete(browserRoutesTable)
                .where(
                    and(
                        eq(browserRoutesTable.agentId, agentId),
                        eq(browserRoutesTable.serverId, serverId)
                    )
                );
        }
        ctx.computerConnections.appBrowsers.revoke(serverId, agentId);
        return browserRoute(ctx.hausDb, input);
    });
