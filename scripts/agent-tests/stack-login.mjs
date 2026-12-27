import { readdirSync } from 'node:fs';
import { insertSignedInConnection } from '../../apps/server/src/model-connections/write-model-connections.ts';
import { connectHausDatabase } from '../../apps/server/src/postgres/connection.ts';
import { parseSecretsKey } from '../../apps/server/src/secrets/sealed-secret.ts';
import { createDevStackStatePaths } from '../dev-stack-shared.mjs';

export function stackSecretsKey(env, provider) {
    if (!env.HAUS_SECRETS_KEY) {
        throw new Error(
            `A ${provider} login on a dev stack needs HAUS_SECRETS_KEY: run through varlock.`
        );
    }
    return parseSecretsKey(env.HAUS_SECRETS_KEY);
}

export async function insertStackLogin(harness, { credential, label, provider, secretsKey }) {
    const database = await connectHausDatabase(stackDatabaseUrl());
    try {
        const connectionId = await insertSignedInConnection(database.db, secretsKey, {
            credential,
            label,
            provider,
            serverId: harness.serverId,
        });
        await harness.trpc('modelConnections.setWebSearch', {
            connectionId,
            enabled: true,
            serverId: harness.serverId,
        });
        return connectionId;
    } finally {
        await database.close();
    }
}

function stackDatabaseUrl() {
    const { postgresSocketRoot } = createDevStackStatePaths({
        baseEnvironment: process.env,
        repositoryRoot: process.cwd(),
    });
    const socket = readdirSync(postgresSocketRoot).find((entry) =>
        /^\.s\.PGSQL\.\d+$/u.test(entry)
    );
    if (!socket) {
        throw new Error(`No PostgreSQL socket under ${postgresSocketRoot}; is the dev stack up?`);
    }
    return `postgres://haus@127.0.0.1:${socket.split('.').at(-1)}/haus`;
}
