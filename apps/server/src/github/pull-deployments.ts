import { and, eq, or, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { pullRequestReadingsTable as readings } from '../postgres/schema.ts';
import { count, field, type Payload, text } from './event-projection/payload.ts';
import { prepareLinkedTaskEvents } from './pull-request-task-events.ts';

export const deploymentFailed = sql<boolean>`exists (
    select 1 from jsonb_each(${readings.deployments}) deployment
    where deployment.value->>'sha' in (${readings.headSha},${readings.mergeSha})
      and deployment.value->>'failed' = 'true'
)`;

export async function recordDeployment(tx: HausDatabase, serverId: string, payload: Payload) {
    const status = field(payload, 'deployment_status');
    const deployment = field(payload, 'deployment');
    const repository = text(field(payload, 'repository'), 'full_name')?.toLowerCase();
    const sha = text(deployment, 'sha');
    const environment = text(status, 'environment') ?? text(deployment, 'environment');
    const state = text(status, 'state');
    const id = count(status, 'id');
    if (
        !repository ||
        !sha ||
        !environment ||
        !id ||
        !Number.isSafeInteger(id) ||
        !state ||
        !['failure', 'error', 'success', 'inactive'].includes(state)
    ) {
        return [];
    }
    const rows = await tx
        .select({
            number: readings.number,
            deployments: readings.deployments,
            head: readings.headSha,
            merge: readings.mergeSha,
        })
        .from(readings)
        .where(
            and(
                eq(readings.serverId, serverId),
                eq(readings.repository, repository),
                or(eq(readings.headSha, sha), eq(readings.mergeSha, sha))
            )
        );
    const events = [];
    for (const row of rows) {
        const previous = row.deployments[environment];
        if (
            previous &&
            (previous.sha === row.head || previous.sha === row.merge) &&
            previous.id >= id
        ) {
            continue;
        }
        const current = Object.fromEntries(
            Object.entries(row.deployments).filter(
                ([, entry]) => entry.sha === row.head || entry.sha === row.merge
            )
        );
        const url = state === 'success' ? text(status, 'environment_url') : null;
        const next = {
            sha,
            id,
            failed: state === 'failure' || state === 'error',
            ...(url ? { url } : {}),
        };
        await tx
            .update(readings)
            .set({ deployments: { ...current, [environment]: next } })
            .where(
                and(
                    eq(readings.serverId, serverId),
                    eq(readings.repository, repository),
                    eq(readings.number, row.number),
                    or(eq(readings.headSha, sha), eq(readings.mergeSha, sha))
                )
            );
        events.push(
            ...(await prepareLinkedTaskEvents(tx, { serverId, repository, number: row.number }))
        );
    }
    return events;
}
