import { createHash, type generateKeyPairSync, sign } from 'node:crypto';
import { getFreePort } from './test-port.ts';
import {
    computerProtocolVersion,
    computerReleaseSigningPayload,
    type SignedComputerRelease,
} from './update-contract.ts';

export async function serveArtifact(bytes: Buffer) {
    const server = Bun.serve({
        fetch: () => new Response(bytes),
        hostname: '127.0.0.1',
        port: await getFreePort(),
    });
    return {
        stop: (closeActiveConnections: boolean) => server.stop(closeActiveConnections),
        url: `http://127.0.0.1:${server.port}/haus-computer`,
    };
}

export function signedRelease(
    artifactUrl: string,
    bytes: Buffer,
    privateKey: ReturnType<typeof generateKeyPairSync>['privateKey']
) {
    const release = {
        artifactUrl,
        protocolVersion: computerProtocolVersion,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        sourceRevision: 'b'.repeat(40),
        version: '1.1.0',
    };
    return {
        release,
        signature: sign(
            null,
            Buffer.from(computerReleaseSigningPayload(release)),
            privateKey
        ).toString('base64'),
    } satisfies SignedComputerRelease;
}
