import { createHash } from 'node:crypto';
import type { StreamedCommand } from '../invocations/stream-process.ts';
import { runtimeSearchPath } from '../runtime-discovery.ts';
import { SystemCdpProber } from './cdp-probe.ts';
import { getBrowserService } from './service.ts';

const blockedCommands = new Set([
    'auth',
    'close',
    'cloud',
    'config',
    'connect',
    'daemon',
    'doctor',
    'exit',
    'init',
    'install',
    'kill',
    'login',
    'logout',
    'mcp',
    'profile',
    'profiles',
    'quit',
    'serve',
    'server',
    'session',
    'sessions',
    'setup',
    'state',
    'stop',
    'uninstall',
    'update',
    'upgrade',
]);

const connectionFlags =
    /^--(?:cdp|profile|session|session-name|namespace|executable-path|auto-connect|provider|config|engine|extension|extensions|headed|proxy|args|state|restore|restore-save)(?:=|$)/u;

const closeTabTimeoutMs = 5_000;

export interface AgentBrowserCommand {
    agentId: string;
    args: string[];
    browserRoot: string;
    cwd?: string;
    signal: AbortSignal;
}

export interface AgentBrowserIdentity {
    readonly label: string;
    readonly session: string;
}

export interface PlannedBrowserInvocation {
    readonly nextOwnedTab: boolean;
    readonly preambleArgs: readonly string[] | null;
    readonly runArgs: readonly string[];
}

export function agentBrowserIdentity(browserRoot: string, agentId: string) {
    const hash = createHash('sha256').update(`${browserRoot}:${agentId}`).digest('hex');
    return {
        label: `haus-${hash.slice(0, 8)}`,
        session: `haus-${hash.slice(0, 20)}`,
    } satisfies AgentBrowserIdentity;
}

export function validateBrowserCommand(args: readonly string[]) {
    const verb = args[0]?.trim() ?? '';
    if (
        verb.length === 0 ||
        verb.startsWith('-') ||
        blockedCommands.has(verb.toLowerCase()) ||
        args.some(
            (arg) =>
                connectionFlags.test(arg) ||
                arg === '--all' ||
                arg === '-p' ||
                arg.startsWith('-p=')
        )
    ) {
        throw new Error(
            'Use a browser page command. Connection overrides and browser-wide lifecycle commands are not allowed.'
        );
    }
}

export function planBrowserInvocation(
    args: readonly string[],
    identity: Pick<AgentBrowserIdentity, 'label'>,
    hasOwnedTab: boolean
) {
    const [verb, sub] = args;
    if (verb === 'tab' && (args.length === 1 || sub === 'list')) {
        return {
            nextOwnedTab: hasOwnedTab,
            preambleArgs: null,
            runArgs: args,
        } satisfies PlannedBrowserInvocation;
    }
    if (verb === 'tab' && sub === 'new') {
        const rest = args.slice(2);
        const runArgs =
            hasOwnedTab || hasOption(rest, '--label')
                ? args
                : ['tab', 'new', '--label', identity.label, ...rest];
        return {
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs,
        } satisfies PlannedBrowserInvocation;
    }
    if (verb === 'tab' && sub === 'close') {
        const closesOwn = args.length === 2 || args[2] === identity.label;
        return {
            nextOwnedTab: closesOwn ? false : hasOwnedTab,
            preambleArgs: null,
            runArgs: args,
        } satisfies PlannedBrowserInvocation;
    }
    if (!hasOwnedTab && verb === 'open' && args.length === 2 && !args[1]?.startsWith('-')) {
        return {
            nextOwnedTab: true,
            preambleArgs: null,
            runArgs: ['tab', 'new', '--label', identity.label, args[1] ?? ''],
        } satisfies PlannedBrowserInvocation;
    }
    if (!hasOwnedTab) {
        return {
            nextOwnedTab: true,
            preambleArgs: ['tab', 'new', '--label', identity.label],
            runArgs: args,
        } satisfies PlannedBrowserInvocation;
    }
    return {
        nextOwnedTab: true,
        preambleArgs: null,
        runArgs: args,
    } satisfies PlannedBrowserInvocation;
}

export async function runAgentBrowserCommand<Result>(
    command: AgentBrowserCommand,
    run: (process: StreamedCommand) => Promise<Result>
) {
    validateBrowserCommand(command.args);
    const service = getBrowserService();
    if (!service || service.root !== command.browserRoot) {
        throw new Error(
            'Browser is disabled or unavailable. Configure it in this Computer’s settings.'
        );
    }
    const identity = agentBrowserIdentity(command.browserRoot, command.agentId);
    return await service.commandQueue.run(async () => {
        command.signal.throwIfAborted();
        if (
            getBrowserService() !== service ||
            (await service.observer.status()).state !== 'healthy'
        ) {
            throw new Error(
                'The selected browser is unavailable. Refresh its Computer settings and try again.'
            );
        }
        const executable = Bun.which('agent-browser', { PATH: runtimeSearchPath() });
        if (!executable) {
            throw new Error('Install agent-browser on this Computer to use Browser commands.');
        }
        const { webSocketDebuggerUrl } = await new SystemCdpProber().attachment(
            service.contract.userDataDir
        );
        const baseArgs = ['--session', identity.session, '--cdp', webSocketDebuggerUrl];
        const plan = planBrowserInvocation(
            command.args,
            identity,
            service.ownedTabs.has(identity.session)
        );
        if (plan.preambleArgs) {
            await runPreamble(
                executable,
                [...baseArgs, ...plan.preambleArgs],
                command.cwd,
                command.signal
            );
            service.ownedTabs.add(identity.session);
        }
        const result = await run({
            args: [...baseArgs, ...plan.runArgs],
            ...(command.cwd ? { cwd: command.cwd } : {}),
            executable,
            signal: command.signal,
        });
        if (plan.nextOwnedTab) {
            service.ownedTabs.add(identity.session);
        } else {
            service.ownedTabs.delete(identity.session);
        }
        return result;
    });
}

export async function closeAgentBrowserSession(input: { agentId: string; browserRoot: string }) {
    const service = getBrowserService();
    if (!service || service.root !== input.browserRoot) {
        return;
    }
    const identity = agentBrowserIdentity(input.browserRoot, input.agentId);
    if (!service.ownedTabs.delete(identity.session)) {
        return;
    }
    try {
        await service.commandQueue.run(async () => {
            if (
                getBrowserService() !== service ||
                (await service.observer.status()).state !== 'healthy'
            ) {
                return;
            }
            const executable = Bun.which('agent-browser', { PATH: runtimeSearchPath() });
            if (!executable) {
                return;
            }
            const { webSocketDebuggerUrl } = await new SystemCdpProber().attachment(
                service.contract.userDataDir
            );
            const child = Bun.spawn(
                [
                    executable,
                    '--session',
                    identity.session,
                    '--cdp',
                    webSocketDebuggerUrl,
                    'tab',
                    'close',
                    identity.label,
                ],
                {
                    signal: AbortSignal.timeout(closeTabTimeoutMs),
                    stderr: 'ignore',
                    stdout: 'ignore',
                }
            );
            await child.exited;
        });
    } catch {
        return;
    }
}

async function runPreamble(
    executable: string,
    args: readonly string[],
    cwd: string | undefined,
    signal: AbortSignal
) {
    const child = Bun.spawn([executable, ...args], {
        ...(cwd ? { cwd } : {}),
        signal,
        stderr: 'pipe',
        stdout: 'ignore',
    });
    const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
    signal.throwIfAborted();
    if (exitCode !== 0) {
        const detail = stderr.trim();
        throw new Error(
            detail
                ? `Could not open an isolated browser tab: ${detail}`
                : 'Could not open an isolated browser tab.'
        );
    }
}

function hasOption(args: readonly string[], flag: string) {
    return args.some((arg) => arg === flag || arg.startsWith(`${flag}=`));
}
