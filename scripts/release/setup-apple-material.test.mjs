import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

function fingerprint(name) {
    const pem = new URL(`./apple-intermediates/${name}.pem`, import.meta.url);
    return new X509Certificate(readFileSync(pem)).fingerprint256.replaceAll(':', '');
}

function setup(t, failure = '') {
    const dir = mkdtempSync(path.join(tmpdir(), 'haus-apple-test-'));
    t.after(() => rmSync(dir, { force: true, recursive: true }));
    const shell = `
        uuidgen() { echo fixture; }
        base64() { cat; }
        security() {
            case "$1" in
                find-certificate)
                    if [[ $# == 4 ]]; then echo "SHA-256 hash: $BUNDLED"
                    else echo "SHA-256 hash: $SYSTEM"; fi ;;
                import)
                    echo "import $2"
                    case "$2" in
                        *developer-id-g2.pem|*wwdr-g3.pem) return 9 ;;
                        *wwdr-g5.pem) if [[ $FAILURE == import ]]; then return 7; fi ;;
                    esac ;;
                find-identity)
                    echo 'Developer ID Application: Test'
                    echo 'Apple Distribution: Test'
                    if [[ $FAILURE != identity ]]; then echo 'Apple Development: Test'; fi ;;
            esac
            return 0
        }
    `;
    const stubs = path.join(dir, 'stubs.sh');
    writeFileSync(stubs, shell);
    return spawnSync('bash', ['./setup-apple-material.sh', 'computer'], {
        cwd: new URL('.', import.meta.url),
        encoding: 'utf8',
        env: {
            BASH_ENV: stubs,
            BUNDLED: fingerprint('developer-id-g2'),
            FAILURE: failure,
            GITHUB_ENV: path.join(dir, 'env'),
            HAUS_RELEASE_APPLE_CERTIFICATES_P12_BASE64: 'fixture',
            HAUS_RELEASE_APPLE_CERTIFICATES_PASSWORD: 'fixture',
            PATH: process.env.PATH,
            RELEASE_AGENT_TOOLING_OP_TOKEN: 'fixture',
            RUNNER_TEMP: dir,
            SYSTEM: fingerprint('wwdr-g3'),
        },
    });
}

test('imports signing identities and only missing Apple intermediates', (t) => {
    const result = setup(t);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /import .*certificates\.p12/);
    assert.match(result.stdout, /import .*wwdr-g5\.pem/);
    assert.match(result.stdout, /import .*wwdr-g6\.pem/);
});

test('an import error still stops signing setup', (t) => {
    assert.equal(setup(t, 'import').status, 7);
});

test('a missing signing identity still stops signing setup', (t) => {
    const result = setup(t, 'identity');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /missing an Apple Development identity/);
});
