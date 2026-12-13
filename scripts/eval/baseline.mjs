import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export function revision(ref = 'HEAD') {
    return execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], {
        encoding: 'utf8',
    }).trim();
}

export function prepareBaseline(ref) {
    const sha = revision(ref);
    const temp = mkdtempDisposableSync(path.join(tmpdir(), 'haus-comparison-'));
    const root = path.join(temp.path, 'source');
    try {
        console.log('Preparing baseline', sha, root);
        execFileSync('git', ['clone', '--local', '--quiet', '--no-checkout', '.', root]);
        execFileSync('git', ['checkout', '--quiet', '--detach', sha], { cwd: root });
        execFileSync('bun', ['run', 'setup:worktree'], { cwd: root, stdio: 'inherit' });
        return { root, sha, temp };
    } catch (error) {
        temp.remove();
        throw error;
    }
}
