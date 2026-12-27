import { idSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import * as z from 'zod';
import {
    agentsTable,
    browserRoutesTable,
    computersTable,
    serversTable,
} from '../../postgres/schema.ts';
import { requireMemberAgent } from '../../server-agents/agent-delivery-control.ts';
import { browserProfile } from '../../server-browser/app-browsers.ts';
import { browserRoutes, browserPolicy } from '../../server-browser/browser-target.ts';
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
        const rules = await browserRoutes(ctx.hausDb, input.serverId);
        const refresh = yield* ctx.computerConnections.appBrowsers.share(
            {
                ...input,
                userId: ctx.userId,
                sessionId: ctx.sessionId,
                domains: rules.map((rule) => rule.domain),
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

export const listSites = memberProcedure.input(scope).query(async ({ ctx, input }) => {
    await requireServerMembership(ctx.hausDb, ctx.member, input.serverId);
    return browserRoutes(ctx.hausDb, input.serverId);
});

export const setSite = memberProcedure
    .input(scope.extend({ domain, computerId: idSchema.nullable(), previous: idSchema.nullable() }))
    .mutation(async ({ ctx, input }) => {
        const { serverId, domain, computerId, previous } = input;
        const { role } = await requireServerMembership(ctx.hausDb, ctx.member, serverId);
        if (role !== 'admin' && role !== 'owner') {
            throw new TRPCError({ code: 'FORBIDDEN' });
        }
        const devices = await ctx.hausDb.transaction(async (tx) => {
            await tx
                .select({ id: serversTable.id })
                .from(serversTable)
                .where(eq(serversTable.id, serverId))
                .for('update');
            const rules = await browserRoutes(tx, serverId);
            const saved = rules.find((r) => r.domain === domain);
            if ((saved?.computerId ?? null) !== previous) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: 'This rule changed. Review the current device.',
                });
            }
            const devices = await tx
                .select({ id: computersTable.id })
                .from(computersTable)
                .where(eq(computersTable.serverId, serverId));
            if (computerId === null) {
                await tx
                    .delete(browserRoutesTable)
                    .where(
                        and(
                            eq(browserRoutesTable.serverId, serverId),
                            eq(browserRoutesTable.domain, domain)
                        )
                    );
                return devices;
            }
            if (!devices.some((device) => device.id === computerId)) {
                throw new TRPCError({
                    code: 'NOT_FOUND',
                    message: 'Device not found on this Server.',
                });
            }
            if (!saved && rules.length >= 100) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: 'This Server already has 100 site rules.',
                });
            }
            const overlap = rules.find(
                (r) => r.domain.endsWith('.' + domain) || domain.endsWith('.' + r.domain)
            );
            if (overlap) {
                throw new TRPCError({
                    code: 'CONFLICT',
                    message: 'This overlaps the rule for ' + overlap.domain + '.',
                });
            }
            await tx
                .insert(browserRoutesTable)
                .values({ serverId, domain, computerId })
                .onConflictDoUpdate({
                    target: [browserRoutesTable.serverId, browserRoutesTable.domain],
                    set: { computerId },
                });
            return devices;
        });
        const rules = await browserRoutes(ctx.hausDb, serverId);
        ctx.computerConnections.appBrowsers.revoke(serverId);
        for (const device of devices) {
            ctx.computerConnections.send(device.id, browserPolicy(rules, device.id));
        }
        return rules;
    });
