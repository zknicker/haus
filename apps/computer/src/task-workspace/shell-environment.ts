import { spawn } from 'node:child_process';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { waitForChildProcess } from '../invocations/pi/shell.ts';
import { runtimeSearchPath } from '../runtime-discovery.ts';

export interface PersonShell {
    home: string;
    shell: string;
}

const systemPath = '/usr/bin:/bin:/usr/sbin:/sbin';
const shellTimeoutMs = 10_000;
const fence = 'haus-shell-environment';
const shellOwn = new Set(['OLDPWD', 'PWD', 'SHLVL', '_']);

export function thisPersonShell() {
    return {
        home: homedir(),
        shell: userInfo().shell || process.env.SHELL || '/bin/zsh',
    } satisfies PersonShell;
}

export async function readPersonEnvironment(person: PersonShell, cwd: string) {
    const base = loginEnvironment(person);
    try {
        return await askShell(person.shell, base, cwd);
    } catch (cause) {
        console.error(
            `Could not read the environment of ${person.shell}, so a workspace command gets a plain one: ${cause instanceof Error ? cause.message : cause}`
        );
        return {
            ...base,
            PATH: runtimeSearchPath({
                currentPath: join(person.home, '.bun', 'bin'),
                homeDirectory: person.home,
            }),
        };
    }
}

export function workspaceEnvironment(
    person: Record<string, string>,
    workspace: { path: string; portBase: number }
) {
    const port = String(workspace.portBase);
    return {
        ...person,
        CONDUCTOR_PORT: port,
        CONDUCTOR_WORKSPACE_PATH: workspace.path,
        HAUS_PORT: port,
        HAUS_WORKSPACE_PATH: workspace.path,
        PORT: port,
    };
}

function loginEnvironment(person: PersonShell) {
    const { username } = userInfo();
    const inherited = ['LANG', 'SSH_AUTH_SOCK', 'TMPDIR', 'TZ'].flatMap((key) => {
        const value = process.env[key];
        return value ? [[key, value] as const] : [];
    });
    return {
        ...Object.fromEntries(inherited),
        HOME: person.home,
        LOGNAME: username,
        PATH: systemPath,
        SHELL: person.shell,
        TERM: 'xterm-256color',
        USER: username,
    } satisfies Record<string, string>;
}

async function askShell(shell: string, env: Record<string, string>, cwd: string) {
    const child = spawn(
        shell,
        ['-ilc', `printf %s ${fence}; /usr/bin/env -0; printf %s ${fence}`],
        {
            cwd,
            detached: true,
            env,
            killSignal: 'SIGKILL',
            stdio: ['ignore', 'pipe', 'ignore'],
            timeout: shellTimeoutMs,
        }
    );
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    const code = await waitForChildProcess(child);
    const [, printed] = Buffer.concat(chunks).toString('utf8').split(fence);
    if (printed === undefined) {
        throw new Error(code === null ? 'it did not answer in time.' : `it exited with ${code}.`);
    }
    return Object.fromEntries(
        printed.split('\0').flatMap((entry) => {
            const at = entry.indexOf('=');
            const key = entry.slice(0, at);
            return at > 0 && !shellOwn.has(key) ? [[key, entry.slice(at + 1)] as const] : [];
        })
    );
}
