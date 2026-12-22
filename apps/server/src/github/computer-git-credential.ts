import type {
    ComputerGitCredential,
    ComputerGitCredentialRequest,
    ComputerGitRefusalCode,
    GithubInstallationPermissions,
} from '@haus/api';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { isAgentAllowedOn } from '../computer-access/agent-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInvocationsTable,
    agentsTable,
    githubInstallationsTable,
} from '../postgres/schema.ts';
import { isRepoOnServer } from '../repos/repo-folder-read.ts';
import { GithubApiError } from './github-api.ts';
import type { createScopedInstallationTokens } from './installation-tokens.ts';

type Reader = Pick<HausDatabase, 'select'>;
type ScopedTokens = ReturnType<typeof createScopedInstallationTokens>;

export async function issueComputerGitCredential(
    db: Reader,
    tokens: ScopedTokens,
    computer: { id: string; serverId: string },
    request: ComputerGitCredentialRequest
) {
    const { repository } = request;
    const agentId =
        request.access === 'write'
            ? await openInvocationAgent(db, computer, request.invocationId)
            : await serverAgent(db, computer.serverId, request.agentId);
    if (agentId === null) {
        return request.access === 'write'
            ? refused('invocation_not_open', 'Only a running Agent command gets a GitHub token.')
            : refused('agent_not_allowed', 'That Agent is not on this Server.');
    }
    if (
        request.access === 'write' &&
        !(await isAgentAllowedOn(db, {
            agentId,
            computerId: computer.id,
            serverId: computer.serverId,
        }))
    ) {
        return refused('agent_not_allowed', 'This Agent no longer has access to this Computer.');
    }
    if (!(await isRepoOnServer(db, { repository, serverId: computer.serverId }))) {
        return refused(
            'repo_not_on_server',
            `${repository} is not one of this Server's repos, so Haus gives no GitHub token for it. An Owner or Admin adds it under Haus → GitHub.`
        );
    }
    const [owner = '', name = ''] = repository.split('/');
    const installation = await liveInstallation(db, computer.serverId, owner);
    if (!installation) {
        return needsAccess(repository);
    }
    try {
        const token = await tokens.read(installation.installationId, {
            permissions: gitPermissions(request.access, installation.permissions),
            repositories: [name],
        });
        const credential: ComputerGitCredential = {
            expiresAt: new Date(token.expiresAt).toISOString(),
            token: token.token,
        };
        return { credential, kind: 'token' as const };
    } catch (cause) {
        if (cause instanceof GithubApiError && cause.failure !== 'retryable') {
            return needsAccess(repository);
        }
        throw cause;
    }
}

function gitPermissions(
    access: ComputerGitCredentialRequest['access'],
    granted: GithubInstallationPermissions
) {
    return {
        contents: access,
        ...(access === 'write' && granted.workflows === 'write'
            ? { workflows: 'write' as const }
            : {}),
    };
}

function needsAccess(repository: string) {
    const [owner] = repository.split('/');
    return refused(
        'github_app_needs_access',
        `The Haus GitHub App needs access to ${repository}. Ask an Owner or Admin to install it on ${owner} with access to ${repository}.`
    );
}

function refused(code: ComputerGitRefusalCode, message: string) {
    return { code, kind: 'refused' as const, message };
}

async function openInvocationAgent(
    db: Reader,
    computer: { id: string; serverId: string },
    invocationId: string
) {
    const [invocation] = await db
        .select({ agentId: agentInvocationsTable.agentId })
        .from(agentInvocationsTable)
        .where(
            and(
                eq(agentInvocationsTable.id, invocationId),
                eq(agentInvocationsTable.serverId, computer.serverId),
                eq(agentInvocationsTable.computerId, computer.id),
                inArray(agentInvocationsTable.state, ['sent', 'accepted'])
            )
        )
        .limit(1);
    return invocation?.agentId ?? null;
}

async function serverAgent(db: Reader, serverId: string, agentId: string) {
    const [agent] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, agentId)))
        .limit(1);
    return agent?.id ?? null;
}

export async function liveInstallation(db: Reader, serverId: string, owner: string) {
    const [installation] = await db
        .select({
            installationId: githubInstallationsTable.installationId,
            permissions: githubInstallationsTable.permissions,
        })
        .from(githubInstallationsTable)
        .where(
            and(
                eq(githubInstallationsTable.serverId, serverId),
                eq(githubInstallationsTable.status, 'active'),
                eq(sql`lower(${githubInstallationsTable.accountLogin})`, owner)
            )
        )
        .limit(1);
    return installation ?? null;
}

export type ComputerGitCredentialAnswer = Awaited<ReturnType<typeof issueComputerGitCredential>>;
