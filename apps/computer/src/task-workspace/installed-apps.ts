import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { WorkspaceApp } from '@haus/api';

const systemApps = {
    finder: '/System/Library/CoreServices/Finder.app',
    terminal: '/System/Applications/Utilities/Terminal.app',
} satisfies Partial<Record<WorkspaceApp, string>>;

const personApps = {
    cursor: 'Cursor.app',
    ghostty: 'Ghostty.app',
    vscode: 'Visual Studio Code.app',
    warp: 'Warp.app',
    xcode: 'Xcode.app',
    zed: 'Zed.app',
} satisfies Partial<Record<WorkspaceApp, string>>;

export function installedApps(home: string, applications = '/Applications') {
    const found = new Map<WorkspaceApp, string>();
    for (const [app, path] of Object.entries(systemApps) as [WorkspaceApp, string][]) {
        if (existsSync(path)) {
            found.set(app, path);
        }
    }
    for (const [app, name] of Object.entries(personApps) as [WorkspaceApp, string][]) {
        const path = [applications, join(home, 'Applications')]
            .map((folder) => join(folder, name))
            .find((candidate) => existsSync(candidate));
        if (path) {
            found.set(app, path);
        }
    }
    return found;
}

export async function openFolder(input: { app: WorkspaceApp; home: string; path: string }) {
    const app = installedApps(input.home).get(input.app);
    if (!app) {
        throw new Error('That app is no longer installed on this Mac.');
    }
    const child = Bun.spawn(['/usr/bin/open', '-a', app, input.path], {
        env: { HOME: input.home, PATH: '/usr/bin:/bin' },
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'ignore',
        timeout: 20_000,
    });
    const [error, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
    if (code !== 0) {
        throw new Error(`The folder did not open: ${error.trim().slice(0, 300) || `exit ${code}`}`);
    }
}
