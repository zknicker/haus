import { and, eq, inArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubWebhookDeliveriesTable } from '../postgres/schema.ts';
import type { GithubDelivery } from './delivery-ingest.ts';
import { field, type Payload, text } from './event-projection/payload.ts';
import { type GithubJsonReviver, githubRequest } from './github-api.ts';
import type { GithubApp } from './github-app.ts';

export interface GithubDeliveryLogEntry {
    deliveredAt: Date;
    event: string | null;
    guid: string;
    id: string;
}

export const githubDeliveryLogReviver: GithubJsonReviver = (key, value, context) =>
    key === 'id' && typeof value === 'number' && context?.source ? context.source : value;

export function readGithubDeliveryLogEntry(entry: Payload) {
    const id = field(entry, 'id');
    const guid = text(entry, 'guid');
    const deliveredAt = new Date(text(entry, 'delivered_at') ?? Number.NaN);
    if (
        typeof id !== 'string' ||
        !/^\d+$/u.test(id) ||
        !guid ||
        guid.length > 64 ||
        Number.isNaN(deliveredAt.getTime())
    ) {
        return null;
    }
    return {
        deliveredAt,
        event: text(entry, 'event'),
        guid,
        id,
    } satisfies GithubDeliveryLogEntry | null;
}

export async function fetchGithubLoggedDelivery(app: GithubApp, entry: GithubDeliveryLogEntry) {
    const response = await githubRequest(
        {
            credential: { jwt: await app.signer.jwt(), kind: 'app' },
            path: `/app/hook/deliveries/${entry.id}`,
        },
        app.transport
    );
    const event = text(response.body, 'event');
    const payload = field(field(response.body, 'request'), 'payload');
    if (!event || payload === null || typeof payload !== 'object') {
        throw new Error(`GitHub delivery ${entry.id} carried no event or payload.`);
    }
    return { event, guid: entry.guid, payload, source: 'recovery' } satisfies GithubDelivery;
}

export async function unfinishedGithubDeliveries(db: HausDatabase, guids: string[]) {
    if (guids.length === 0) {
        return new Set();
    }
    const done = await db
        .select({ guid: githubWebhookDeliveriesTable.deliveryGuid })
        .from(githubWebhookDeliveriesTable)
        .where(
            and(
                inArray(githubWebhookDeliveriesTable.deliveryGuid, guids),
                eq(githubWebhookDeliveriesTable.state, 'done')
            )
        );
    const finished = new Set(done.map((row) => row.guid));
    return new Set(guids.filter((guid) => !finished.has(guid)));
}
