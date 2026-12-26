import type { HausDatabase } from '../postgres/connection.ts';
import { violatesConstraint } from '../postgres/constraint-violation.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { serverMembershipsTable, serversTable } from '../postgres/schema.ts';
import type { ServerDetail } from './contracts.ts';

export interface CreateServerInput {
    displayName: string;
    slug: string;
    userId: string;
}

export class ServerSlugTakenError extends Error {
    constructor(slug: string) {
        super(`The Server address /${slug} is already taken.`);
        this.name = 'ServerSlugTakenError';
    }
}

export async function createServer(db: HausDatabase, input: CreateServerInput) {
    const server = { displayName: input.displayName, id: createOpaqueId('srv'), slug: input.slug };

    try {
        await db.transaction(async (tx) => {
            await tx.insert(serversTable).values(server);
            await tx.insert(serverMembershipsTable).values({
                id: createOpaqueId('mem'),
                role: 'owner',
                serverId: server.id,
                userId: input.userId,
            });
        });
    } catch (cause) {
        if (violatesConstraint(cause, 'servers_slug_key')) {
            throw new ServerSlugTakenError(input.slug);
        }

        throw cause;
    }

    return {
        channels: [],
        displayName: server.displayName,
        id: server.id,
        role: 'owner',
        slug: server.slug,
        viewerUserId: input.userId,
    } satisfies ServerDetail;
}
