import { expect, test } from 'bun:test';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { untilFileEvent } from './file-events.test-support.ts';
import {
    type ComputerUpdateProgress,
    computerProtocolVersion,
    computerReleaseSigningPayload,
} from './update-contract.ts';
import { serveArtifact, signedRelease } from './update-release.fixture.ts';
import {
    admitActiveRun,
    readUpdateProgress,
    runSignedUpdate,
    verifySignedRelease,
} from './update.ts';

test('a signed update waits without a kill timeout, then installs and restarts', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const tarball = Buffer.from('verified computer tarball');
    const peer = await serveArtifact(tarball);
    const keys = generateKeyPairSync('ed25519');
    const release = signedRelease(peer.url, tarball, keys.privateKey);
    const clearRun = await admitActiveRun(dataRoot, 'run_active');
    expect(clearRun).not.toBeNull();
    let installed = false;
    let restarted = false;
    let activeReports = 0;
    const rechecked = Promise.withResolvers<void>();

    try {
        const updating = runSignedUpdate({
            currentVersion: '1.0.0',
            dataRoot,
            install: async (path) => {
                expect(await readFile(path)).toEqual(tarball);
                installed = true;
            },
            onProgress: (update) => {
                if (update.phase === 'waiting-for-agents' && update.activeAgentCount === 1) {
                    activeReports += 1;
                    if (activeReports === 2) {
                        rechecked.resolve();
                    }
                }
            },
            publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
            release,
            restart: async () => {
                restarted = true;
            },
            verifyArtifact: async () => undefined,
        });

        await waitForPhase(dataRoot, 'waiting-for-agents');
        expect(installed).toBe(false);
        expect(await admitActiveRun(dataRoot, 'run_too_late')).toBeNull();

        await Promise.race([
            rechecked.promise,
            updating.then(() => {
                throw new Error('The update finished while an Agent was still active.');
            }),
        ]);
        expect(installed).toBe(false);

        await clearRun?.();
        await updating;
        expect(installed).toBe(true);
        expect(restarted).toBe(true);
        expect((await readUpdateProgress(dataRoot)).phase).toBe('restarting');
    } finally {
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('a direct observer sees every phase in order with real byte counts', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const tarball = Buffer.from('verified computer tarball');
    const peer = await serveArtifact(tarball);
    const keys = generateKeyPairSync('ed25519');
    const release = signedRelease(peer.url, tarball, keys.privateKey);
    const observed: ComputerUpdateProgress[] = [];

    try {
        const outcome = await runSignedUpdate({
            currentVersion: '1.0.0',
            dataRoot,
            install: async () => undefined,
            onProgress: (update) => {
                observed.push(update);
            },
            publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
            release,
            restart: async () => undefined,
            verifyArtifact: async () => undefined,
        });
        expect(outcome).toEqual({ status: 'updated', version: '1.1.0' });
        const phases = observed
            .map((update) => update.phase)
            .filter((phase, index, all) => phase !== all[index - 1]);
        expect(phases).toEqual([
            'requested',
            'downloading',
            'verifying',
            'waiting-for-agents',
            'installing',
            'restarting',
        ]);
        const downloads = observed.filter((update) => update.phase === 'downloading');
        const lastDownload = downloads.at(-1);
        expect(lastDownload?.downloadedBytes).toBe(tarball.length);
        expect(lastDownload?.totalBytes).toBe(tarball.length);
    } finally {
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('failed signature verification never touches Computer data or installs', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const durablePath = join(dataRoot, 'servers', 'srv_test', 'attachment.json');
    await Bun.write(durablePath, '{"credential":"keep"}\n', { createPath: true });
    const keys = generateKeyPairSync('ed25519');
    const wrongKeys = generateKeyPairSync('ed25519');
    const tarball = Buffer.from('untrusted');
    const release = signedRelease('https://example.test/haus-computer', tarball, keys.privateKey);
    let installed = false;

    try {
        expect(() =>
            verifySignedRelease(
                release,
                wrongKeys.publicKey.export({ format: 'pem', type: 'spki' }).toString()
            )
        ).toThrow('signature verification failed');
        await expect(
            runSignedUpdate({
                currentVersion: '1.0.0',
                dataRoot,
                install: async () => {
                    installed = true;
                },
                publicKey: wrongKeys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
                release,
                restart: async () => undefined,
                verifyArtifact: async () => undefined,
            })
        ).rejects.toThrow('signature verification failed');
        expect(installed).toBe(false);
        expect(await readFile(durablePath, 'utf8')).toBe('{"credential":"keep"}\n');
        expect((await readUpdateProgress(dataRoot)).phase).toBe('failed');
    } finally {
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('a Server-authorized future protocol release upgrades this Computer', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const tarball = Buffer.from('future');
    const peer = await serveArtifact(tarball);
    const keys = generateKeyPairSync('ed25519');
    const release = signedRelease(peer.url, tarball, keys.privateKey);
    release.release.protocolVersion = computerProtocolVersion + 1;
    release.signature = sign(
        null,
        Buffer.from(computerReleaseSigningPayload(release.release)),
        keys.privateKey
    ).toString('base64');
    let installed = false;

    try {
        await runSignedUpdate({
            currentVersion: '1.0.0',
            dataRoot,
            install: async () => {
                installed = true;
            },
            publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
            release,
            restart: async () => undefined,
            verifyArtifact: async () => undefined,
        });
        expect(installed).toBe(true);
    } finally {
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('an older protocol release cannot downgrade this Computer', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const keys = generateKeyPairSync('ed25519');
    const release = signedRelease(
        'https://example.test/haus-computer',
        Buffer.from('older'),
        keys.privateKey
    );
    release.release.protocolVersion = 2;
    release.signature = sign(
        null,
        Buffer.from(computerReleaseSigningPayload(release.release)),
        keys.privateKey
    ).toString('base64');

    try {
        await expect(
            runSignedUpdate({
                currentVersion: '1.0.0',
                dataRoot,
                publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
                release,
                restart: async () => undefined,
                verifyArtifact: async () => undefined,
            })
        ).rejects.toThrow('protocol is older');
    } finally {
        await rm(dataRoot, { force: true, recursive: true });
    }
});

test('one physical Computer runs only one update job', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-test-'));
    const tarball = Buffer.from('verified computer tarball');
    const peer = await serveArtifact(tarball);
    const keys = generateKeyPairSync('ed25519');
    const release = signedRelease(peer.url, tarball, keys.privateKey);
    const clearRun = await admitActiveRun(dataRoot, 'run_active');
    let installs = 0;
    let restarts = 0;
    const input = {
        currentVersion: '1.0.0',
        dataRoot,
        install: async () => {
            installs += 1;
        },
        publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
        release,
        restart: async () => {
            restarts += 1;
        },
        verifyArtifact: async () => undefined,
    };

    try {
        const first = runSignedUpdate(input);
        await waitForPhase(dataRoot, 'waiting-for-agents');
        const concurrent = await runSignedUpdate(input);
        expect(concurrent.status).toBe('already-running');
        if (concurrent.status === 'already-running') {
            expect(concurrent.progress.phase).toBe('waiting-for-agents');
            expect(concurrent.progress.targetVersion).toBe('1.1.0');
        }
        await clearRun?.();
        expect((await first).status).toBe('updated');
        expect(installs).toBe(1);
        expect(restarts).toBe(1);
    } finally {
        peer.stop(true);
        await rm(dataRoot, { force: true, recursive: true });
    }
});

function waitForPhase(
    dataRoot: string,
    phase: Awaited<ReturnType<typeof readUpdateProgress>>['phase']
) {
    return untilFileEvent(
        dataRoot,
        async () => (await readUpdateProgress(dataRoot)).phase === phase
    );
}
