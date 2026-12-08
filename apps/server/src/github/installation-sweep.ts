import { and, eq, ne } from 'drizzle-orm';
import { type BootSweep, type SweepTimers, startBootSweep } from '../boot-sweep.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { GithubApp } from './github-app.ts';
import { reconcileGithubInstallation } from './installation-reconcile.ts';
import { refreshGithubRepositoryAccess } from './repository-access.ts';
import { syncGithubTriggerProblems } from './trigger-problem-sync.ts';
import { type GithubTriggerProblemEntered, problemWakes } from './trigger-problems.ts';

const sweepIntervalMs = 60 * 60_000;

export interface GithubInstallationSweepDependencies {
    app: GithubApp;
    clock: { now(): Date };
    db: HausDatabase;
    wake?(wakes: { agentId: string; serverId: string }[]): void;
}

export async function sweepGithubInstallations(
    dependencies: GithubInstallationSweepDependencies
): Promise<GithubTriggerProblemEntered[]> {
    const { app, db } = dependencies;
    const live = await db
        .select({
            id: githubInstallationsTable.id,
            installationId: githubInstallationsTable.installationId,
            serverId: githubInstallationsTable.serverId,
        })
        .from(githubInstallationsTable)
        .where(ne(githubInstallationsTable.status, 'removed'));
    const entered: GithubTriggerProblemEntered[] = [];
    for (const installation of live) {
        const outcome = await reconcileGithubInstallation(
            { app: app.signer, clock: dependencies.clock, db, transport: app.transport },
            { githubInstallationId: installation.installationId }
        );
        let found: GithubTriggerProblemEntered[] = [];
        if (outcome.kind === 'reconciled') {
            found = outcome.entered;
        } else if (outcome.kind === 'retry') {
            found = await resyncFromStoredState(dependencies, installation);
        }
        if (found.length > 0) {
            dependencies.wake?.(problemWakes(installation.serverId, found));
        }
        entered.push(...found);
    }
    return entered;
}

export function startGithubInstallationSweep(
    dependencies: GithubInstallationSweepDependencies,
    timers?: SweepTimers
): BootSweep {
    return startBootSweep({
        intervalMs: sweepIntervalMs,
        name: 'GitHub installation sweep',
        run: () => sweepGithubInstallations(dependencies),
        timers,
    });
}

export function githubSignedInHook(
    app: GithubApp | null,
    db: HausDatabase,
    wake?: GithubInstallationSweepDependencies['wake']
): ((connection: { id: string; preset: string | null; serverId: string }) => Promise<void>) | null {
    if (!app) {
        return null;
    }
    const dependencies = { app, clock: { now: () => new Date() }, db };
    return async (connection) => {
        if (connection.preset !== 'github') {
            return;
        }
        const live = await dependencies.db
            .select({
                id: githubInstallationsTable.id,
                serverId: githubInstallationsTable.serverId,
            })
            .from(githubInstallationsTable)
            .where(
                and(
                    eq(githubInstallationsTable.serverId, connection.serverId),
                    eq(githubInstallationsTable.connectionId, connection.id),
                    ne(githubInstallationsTable.status, 'removed')
                )
            );
        for (const installation of live) {
            const access = await refreshGithubRepositoryAccess(
                {
                    clock: dependencies.clock,
                    db: dependencies.db,
                    transport: dependencies.app.transport,
                },
                installation
            );
            if (access.kind !== 'retry' && access.entered.length > 0) {
                wake?.(problemWakes(installation.serverId, access.entered));
            }
        }
    };
}

async function resyncFromStoredState(
    dependencies: GithubInstallationSweepDependencies,
    installation: { id: string; serverId: string }
) {
    const now = dependencies.clock.now();
    return await dependencies.db.transaction(async (tx) => {
        await lockServerRow(tx, installation.serverId);
        const [row] = await tx
            .select()
            .from(githubInstallationsTable)
            .where(
                and(
                    eq(githubInstallationsTable.serverId, installation.serverId),
                    eq(githubInstallationsTable.id, installation.id)
                )
            )
            .limit(1);
        return row && row.status !== 'removed'
            ? await syncGithubTriggerProblems(tx, { installation: row, now })
            : [];
    });
}
