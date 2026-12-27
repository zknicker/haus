#!/usr/bin/env bun
import {
    createDevAuthSession,
    createTrpc,
    resolveFlag,
    resolveServerUrl,
    selectServer,
} from '../eval-connection.mjs';
import { insertStackLogin, stackSecretsKey } from './stack-login.mjs';

export const thisMacLabel = 'This Mac';

export async function ensureThisMacLogin(harness, env = process.env) {
    const { connections } = await harness.trpc('modelConnections.list', {
        serverId: harness.serverId,
    });
    const own = connections.find(
        (connection) => connection.provider === 'gemini' && connection.label === thisMacLabel
    );
    return (
        own?.id ??
        (await insertStackLogin(harness, {
            credential: { kind: 'antigravity-login', loginId: 'this-mac' },
            label: thisMacLabel,
            provider: 'gemini',
            secretsKey: stackSecretsKey(env, 'gemini'),
        }))
    );
}

if (import.meta.main) {
    const serverUrl = resolveServerUrl(process.cwd());
    const auth = await createDevAuthSession(serverUrl);
    try {
        const trpc = createTrpc(auth, serverUrl);
        const server = selectServer(await trpc('server.list'), resolveFlag('--server-id'));
        const connectionId = await ensureThisMacLogin({ serverId: server.id, trpc });
        console.log(
            `${server.displayName} runs Gemini on this Mac's Antigravity login (${connectionId}).`
        );
    } finally {
        await auth.close();
    }
}
