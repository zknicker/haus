import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const workspaceRoot = fileURLToPath(new URL('../../../', import.meta.url));

process.chdir(workspaceRoot);

const chrome = await chromium.launch({ channel: 'chrome' }).catch((error: unknown) => {
    throw new Error('App e2e runs in installed Google Chrome; install Chrome first.', {
        cause: error,
    });
});
await chrome.close();
console.log('[haus-e2e] Google Chrome found.');

await runStep('Build Haus SDK', process.execPath, ['run', '--filter', '@haus/sdk', 'build'], {
    cwd: workspaceRoot,
});

function runStep(label: string, command: string, args: string[], options: { cwd?: string } = {}) {
    console.log(`[haus-e2e] ${label}...`);

    return new Promise<void>((resolve, reject) => {
        const child = spawn(command, args, {
            cwd: options.cwd,
            env: process.env,
            stdio: 'inherit',
        });

        child.on('error', reject);
        child.on('exit', (code, signal) => {
            if (code === 0) {
                console.log(`[haus-e2e] ${label} complete.`);
                resolve();
                return;
            }

            reject(
                new Error(
                    `${label} failed (${signal ?? code ?? 'unknown'}): ${command} ${args.join(' ')}`
                )
            );
        });
    });
}
