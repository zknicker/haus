import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const opensslAvailable = spawnSync('openssl', ['version']).status === 0;

export const certificateHosts = [
    'internal.example.test',
    'pinned.example.test',
    'public.example.test',
];

export async function createTestCertificates() {
    const dir = await mkdtemp(join(tmpdir(), 'haus-safe-fetch-tls-'));
    const run = (args: string[]) => {
        const result = spawnSync('openssl', args, { cwd: dir });
        if (result.status !== 0) {
            throw new Error(`openssl ${args.join(' ')} failed: ${result.stderr}`);
        }
    };
    const subjectNames = [...certificateHosts.map((host) => `DNS:${host}`), 'IP:127.0.0.1'];
    await writeFile(join(dir, 'ext.cnf'), `[v3]\nsubjectAltName = ${subjectNames.join(',')}\n`);
    run([
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        'ca.key',
        '-out',
        'ca.crt',
        '-days',
        '2',
        '-subj',
        '/CN=Haus Test Root CA',
    ]);
    run([
        'req',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        'leaf.key',
        '-out',
        'leaf.csr',
        '-subj',
        '/CN=public.example.test',
    ]);
    run([
        'x509',
        '-req',
        '-in',
        'leaf.csr',
        '-CA',
        'ca.crt',
        '-CAkey',
        'ca.key',
        '-CAcreateserial',
        '-out',
        'leaf.crt',
        '-days',
        '2',
        '-extfile',
        'ext.cnf',
        '-extensions',
        'v3',
    ]);
    const [ca, caKey, cert, key] = await Promise.all(
        ['ca.crt', 'ca.key', 'leaf.crt', 'leaf.key'].map((name) => readFile(join(dir, name)))
    );
    return {
        ca,
        directory: dir,
        leaf: { cert, key },
        remove: () => rm(dir, { force: true, recursive: true }),
        mismatchedName: { cert: ca, key: caKey },
    };
}
