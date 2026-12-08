import { type AmazonProductIdentity, type AmazonProductResult, chipConnection } from '@haus/api';
import { asc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable } from '../postgres/schema.ts';
import type { McpRuntime } from '../server-mcp/runtime.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { lookupProductSummary } from './lookup-products.ts';
import { type ProductCache, readThroughCache } from './product-cache.ts';

const cacheTtlMs = 5 * 60_000;

const caches = new WeakMap<McpRuntime, ProductCache<AmazonProductResult>>();

export function clearAmazonProductCache(runtime: McpRuntime) {
    caches.delete(runtime);
}

/** One chip summary; `null` means the Server has no connected RankWrangler account. */
export async function readAmazonProductSummary(
    db: HausDatabase,
    runtime: McpRuntime,
    member: HausUser | null,
    input: { serverId: string; product: AmazonProductIdentity }
): Promise<AmazonProductResult | null> {
    const source = await connectedSource(db, runtime, member, input.serverId);
    if (!source) {
        return null;
    }
    return await readThroughCache({
        cache: source.cache,
        key: source.keyOf(input.product),
        lookup: () => lookupProductSummary(source.read, input.product),
        // Transient and final misses are never cached.
        ttlOf: (result) => (result.status === 'found' ? cacheTtlMs : null),
    });
}

async function connectedSource(
    db: HausDatabase,
    runtime: McpRuntime,
    member: HausUser | null,
    serverId: string
) {
    await requireServerMembership(db, member, serverId);
    const connection = chipConnection(
        'amazon-product',
        await db
            .select()
            .from(mcpConnectionsTable)
            .where(eq(mcpConnectionsTable.serverId, serverId))
            .orderBy(asc(mcpConnectionsTable.id))
    );
    if (!connection) {
        return null;
    }
    let runtimeCaches = caches.get(runtime);
    if (!runtimeCaches) {
        runtimeCaches = new Map();
        caches.set(runtime, runtimeCaches);
    }
    return {
        cache: runtimeCaches,
        keyOf: (product: AmazonProductIdentity) =>
            JSON.stringify([connection.id, connection.accountLabel, product]),
        read: (args: Record<string, unknown>) => runtime.readAmazonProducts(connection.id, args),
    };
}
