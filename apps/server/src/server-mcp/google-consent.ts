import type { Client } from '@modelcontextprotocol/client';
import { and, eq, gt, isNotNull, lt, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    decisionsTable,
    googleApprovalsTable,
    projectMcpConnectionGrantsTable as grants,
} from '../postgres/schema.ts';
import { readMcpSecret } from './connection-secret.ts';
import {
    callGoogleWorkspace,
    googleBinding,
    googleStopped,
    type GoogleConsent,
} from './google-workspace.ts';
import { agentProjectId, type AgentScope } from './project-grants.ts';
import type { McpRequestOptions } from './tool-catalog.ts';

export async function invokeGoogle(
    db: HausDatabase,
    scope: AgentScope,
    connectionId: string,
    client: Client,
    name: string,
    args: Record<string, unknown>,
    options: McpRequestOptions
) {
    const ready = await prepareGoogleCall(db, scope, connectionId, name, args);
    if (ready.kind === 'called') {
        return ready;
    }
    options.signal.throwIfAborted();
    const response = await callGoogleWorkspace(client, name, args, options, ready.consent);
    if (response.kind === 'called') {
        return response;
    }
    return { ...response, binding: ready.binding, operatorId: ready.operatorId, connectionId };
}

async function prepareGoogleCall(
    db: HausDatabase,
    scope: AgentScope,
    connectionId: string,
    name: string,
    args: Record<string, unknown>
) {
    const { googleAccount } = await readMcpSecret(db, connectionId);
    const [grant] = await db
        .select({
            key: sql<string>`${grants.projectId} || ':' || extract(epoch from ${grants.createdAt})::text`,
        })
        .from(grants)
        .where(
            and(
                eq(grants.connectionId, connectionId),
                eq(grants.serverId, scope.serverId),
                eq(grants.projectId, agentProjectId(scope))
            )
        );
    if (!googleAccount || !grant) {
        return {
            kind: 'called',
            result: googleStopped('Reconnect Google in Haus and check this Project’s access.'),
        } as const;
    }
    const binding = googleBinding({
        agentId: scope.agentId,
        connectionId,
        name,
        args,
        generation: googleAccount.generation,
        grant: grant.key,
    });
    const response = await claimGoogleAnswer(db, binding, googleAccount.operatorId);
    if (response.kind === 'blocked') {
        return { kind: 'called', result: googleStopped(response.message) } as const;
    }
    return {
        kind: 'ready',
        binding,
        operatorId: googleAccount.operatorId,
        consent: response.consent,
    } as const;
}

export async function claimGoogleAnswer(db: HausDatabase, binding: string, operatorId: string) {
    const [prior] = await db
        .select({
            status: decisionsTable.status,
            index: decisionsTable.answerOptionIndex,
            owner: decisionsTable.addresseeUserId,
            expiresAt: googleApprovalsTable.expiresAt,
            decisionId: googleApprovalsTable.decisionId,
            requestState: googleApprovalsTable.requestState,
        })
        .from(googleApprovalsTable)
        .innerJoin(decisionsTable, eq(decisionsTable.id, googleApprovalsTable.decisionId))
        .where(eq(googleApprovalsTable.binding, binding));
    if (!prior) {
        return { kind: 'ready', consent: undefined } as const;
    }
    const now = new Date();
    if (prior.expiresAt <= now) {
        await db
            .delete(googleApprovalsTable)
            .where(
                and(
                    eq(googleApprovalsTable.binding, binding),
                    lt(googleApprovalsTable.expiresAt, now)
                )
            );
        return {
            kind: 'blocked',
            message: 'The Google review expired. A new request needs a fresh review.',
        } as const;
    }
    if (prior.status === 'open') {
        return {
            kind: 'blocked',
            message: 'A Google Decision is already open. Wait for the answer.',
        } as const;
    }
    if (
        prior.owner !== operatorId ||
        prior.status !== 'answered' ||
        prior.index === null ||
        !prior.requestState
    ) {
        return {
            kind: 'blocked',
            message:
                'No unused approval for this action. Check the Decision and the latest Google state before proceeding.',
        } as const;
    }
    const claimed = await db
        .update(googleApprovalsTable)
        .set({ requestState: null })
        .where(
            and(
                eq(googleApprovalsTable.decisionId, prior.decisionId),
                isNotNull(googleApprovalsTable.requestState),
                gt(googleApprovalsTable.expiresAt, now)
            )
        )
        .returning({ id: googleApprovalsTable.decisionId });
    if (!claimed.length) {
        return { kind: 'blocked', message: 'This Google Decision has already been used.' } as const;
    }
    const consent: GoogleConsent = {
        choice: prior.index === 1 ? 'ALLOW_ONCE' : 'DENY_ONCE',
        requestState: prior.requestState,
    };
    return { kind: 'ready', consent } as const;
}
