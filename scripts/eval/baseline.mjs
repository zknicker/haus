import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, symlinkSync } from 'node:fs';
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

export function exportPrompt(ref) {
    const sha = revision(ref);
    const temp = mkdtempDisposableSync(path.join(tmpdir(), 'haus-prompt-'));
    const prompt = 'packages/agent-prompt';
    try {
        const archive = execFileSync('git', ['archive', sha, prompt], {
            maxBuffer: 64 * 1024 * 1024,
        });
        execFileSync('tar', ['-x', '-C', temp.path], { input: archive });
        symlinkSync(
            path.resolve(prompt, 'node_modules'),
            path.join(temp.path, prompt, 'node_modules')
        );
        return { root: path.join(temp.path, prompt), sha, temp };
    } catch (error) {
        temp.remove();
        throw error;
    }
}
