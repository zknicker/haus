import type { McpPreset } from '@haus/api';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { mcpConnectionsTable, serversTable } from '../src/postgres/schema.ts';
import { emptySecret, type McpSecret } from '../src/server-mcp/connection-secret.ts';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import { makeServerRuntime } from '../src/server-runtime.ts';
import { startMigratedDatabase } from './postgres-cluster.ts';

export async function createOAuthFixture() {
    const cluster = await startMigratedDatabase();
    const connection = await connectHausDatabase(cluster.databaseUrl);
    const effect = makeServerRuntime();
    const runtime = new McpRuntime(connection.db, effect);
    const serverId = 'srv_oauthfixture';
    await connection.db
        .insert(serversTable)
        .values({ displayName: 'OAuth fixture', id: serverId, slug: 'oauth-fixture' });
    return {
        async close() {
            await runtime.close();
            await effect.dispose();
            await connection.close();
            await cluster.stop();
        },
        runtime,
        async seed(preset: McpPreset, url: string, initial: McpSecret = emptySecret()) {
            const id = createOpaqueId('mcp');
            await connection.db.insert(mcpConnectionsTable).values({
                auth: 'oauth',
                connected: false,
                headerNames: [],
                id,
                name: 'OAuth fixture',
                preset,
                serverId,
                tools: [],
                url,
            });
            await runtime.writeSecret(id, initial);
            return id;
        },
    };
}
