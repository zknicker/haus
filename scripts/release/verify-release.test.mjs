import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { assertSelectedJobResults, writeReleaseSummary } from './verify-release.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const setupApple = path.join(repositoryRoot, 'scripts/release/setup-apple-material.sh');
const cleanupApple = path.join(repositoryRoot, 'scripts/release/cleanup-apple-material.sh');

test('summary and Apple lifecycle helpers expose outcomes and clean temporary files', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'haus-release-test-'));
    try {
        const summaryPath = path.join(directory, 'summary');
        writeReleaseSummary({
            summaryPath,
            verification: { message: 'verified release' },
            targets: { computer: true, agent: false, app: false, ios: false, server: true },
            iosShipped: false,
        });
        const summary = readFileSync(summaryPath, 'utf8');
        assert.match(summary, /\| iOS \| unchanged \|/);
        assert.doesNotMatch(summary, /iOS did not ship/);
        assert.match(summary, /\| Computer \| published \|/);
        assert.match(summary, /\| Haus Agent \| unchanged \|/);
        assert.match(summary, /\| App \| unchanged \|/);
        assert.match(summary, /Production Server deployed and publicly verified/);

        const setup = spawnSync('bash', [setupApple, 'computer'], {
            cwd: repositoryRoot,
            encoding: 'utf8',
            env: {
                ...process.env,
                RELEASE_AGENT_TOOLING_OP_TOKEN: 'test-token',
                HAUS_RELEASE_APPLE_CERTIFICATES_P12_BASE64: '',
                HAUS_RELEASE_APPLE_CERTIFICATES_PASSWORD: '',
                RUNNER_TEMP: directory,
                GITHUB_ENV: path.join(directory, 'env'),
            },
        });
        assert.notEqual(setup.status, 0);
        assert.match(
            setup.stderr,
            /Missing release material HAUS_RELEASE_APPLE_CERTIFICATES_P12_BASE64/
        );

        const material = Object.fromEntries(
            Object.entries({
                APPLE_API_KEY_PATH: 'AuthKey_TEST.p8',
                HAUS_RELEASE_CERTIFICATE_PATH: 'certificate.p12',
                HAUS_RELEASE_NOTIFICATION_SERVICE_PROVISIONING_PROFILE_PATH:
                    'extension.mobileprovision',
                HAUS_RELEASE_PROVISIONING_PROFILE_PATH: 'profile.mobileprovision',
                HAUS_RELEASE_WIDGETS_PROVISIONING_PROFILE_PATH: 'widgets.mobileprovision',
            }).map(([variable, file]) => [variable, path.join(directory, file)])
        );
        for (const materialPath of Object.values(material)) {
            writeFileSync(materialPath, 'temporary release material');
        }
        const cleanup = spawnSync('bash', [cleanupApple], {
            cwd: repositoryRoot,
            encoding: 'utf8',
            env: {
                ...process.env,
                ...material,
                HAUS_RELEASE_KEYCHAIN_PATH: path.join(directory, 'missing.keychain-db'),
            },
        });
        assert.equal(cleanup.status, 0, cleanup.stderr);
        assert.deepEqual(Object.values(material).filter(existsSync), []);
    } finally {
        rmSync(directory, { force: true, recursive: true });
    }
});

test('finalization rejects a skipped selected job', () => {
    const targets = { computer: false, agent: false, app: false, ios: false, server: true };
    assertSelectedJobResults({
        targets,
        results: {
            publish_server: { result: 'success' },
            promote_server: { result: 'success' },
        },
    });
    assert.throws(
        () =>
            assertSelectedJobResults({
                targets,
                results: {
                    publish_server: { result: 'success' },
                    promote_server: { result: 'skipped' },
                },
            }),
        /promote_server ended skipped/
    );
});
