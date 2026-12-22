import { createHash } from 'node:crypto';
import type { StreamedCommand } from '../invocations/stream-process.ts';
import { runtimeSearchPath } from '../runtime-discovery.ts';
import { browserVaults } from '../secrets/login-items.ts';
import { SystemCdpProber } from './cdp-probe.ts';
import { fillLogin } from './fill-login.ts';
import { browserLogin } from './logins.ts';
import { getBrowserService } from './service.ts';
import { planBrowserInvocation, validateBrowserCommand, readTabList } from './tab-plan.ts';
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

export function agentBrowserIdentity(browserRoot: string, agentId: string) {
    const hash = createHash('sha256').update(`${browserRoot}:${agentId}`).digest('hex');
    return {
        label: `haus-${hash.slice(0, 8)}`,
        session: `haus-${hash.slice(0, 20)}`,
    } satisfies AgentBrowserIdentity;
}

export async function runAgentBrowserCommand<Result extends { outcome: string; exitCode?: number }>(
    command: AgentBrowserCommand,
    run: (process: StreamedCommand) => Promise<Result>,
    complete: (message: string) => Result
) {
    validateBrowserCommand(command.args);
    const [verb, site] = command.args;
    if (verb === 'logins' && site) {
        return complete(
            await browserLogin(
                command.args,
                await browserVaults(command.browserRoot, command.signal)
            )
        );
    }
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
        const { webSocketDebuggerUrl, port } = await new SystemCdpProber().attachment(
            service.contract.userDataDir
        );
        const baseArgs = ['--session', identity.session, '--cdp', webSocketDebuggerUrl];
        const owned = service.ownedTabs.get(identity.session) ?? [];
        const prepare = (args: readonly string[]) =>
            runPreamble(executable, [...baseArgs, ...args], command.cwd, command.signal);
        const inspect =
            owned.length &&
            !(command.args[0] === 'tab' && ['new', 'list'].includes(command.args[1] ?? 'list'));
        const live = inspect ? readTabList(await prepare(['--json', 'tab', 'list'])) : [];
        const plan = planBrowserInvocation(command.args, identity, owned, live);
        if (plan.preambleArgs) {
            await prepare(plan.preambleArgs);
            service.ownedTabs.set(identity.session, plan.nextTabs);
        }
        if (verb === 'logins' || verb === 'autofill') {
            const selected = readTabList(await prepare(['--json', 'tab', 'list'])).find(
                (tab) => tab.active && tab.label === plan.nextTabs.at(-1)
            );
            if (!selected?.url) {
                throw new Error('Open the sign-in page in this Agent’s tab first.');
            }
            const vaults = await browserVaults(command.browserRoot, command.signal);
            return complete(
                await browserLogin(command.args, vaults, {
                    url: selected.url,
                    fill: async (origin, login) => {
                        const active = readTabList(await prepare(['--json', 'tab', 'list'])).find(
                            (tab) => tab.active
                        );
                        if (
                            getBrowserService() !== service ||
                            active?.label !== selected.label ||
                            active?.tabId !== selected.tabId ||
                            active?.url !== selected.url
                        ) {
                            throw new Error('The browser connection changed.');
                        }
                        return fillLogin({ signal: command.signal, prepare, port, origin, login });
                    },
                })
            );
        }
        const result = await run({
            args: [...baseArgs, ...plan.runArgs],
            ...(command.cwd ? { cwd: command.cwd } : {}),
            executable,
            signal: command.signal,
        });
        if (result.outcome === 'completed' && !result.exitCode) {
            service.ownedTabs.set(identity.session, plan.nextTabs);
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

    try {
        await service.commandQueue.run(async () => {
            const labels = service.ownedTabs.get(identity.session);
            service.ownedTabs.delete(identity.session);
            if (!labels?.length) {
                return;
            }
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
            for (const label of labels) {
                const child = Bun.spawn(
                    [
                        executable,
                        '--session',
                        identity.session,
                        '--cdp',
                        webSocketDebuggerUrl,
                        'tab',
                        'close',
                        label,
                    ],
                    {
                        signal: AbortSignal.timeout(closeTabTimeoutMs),
                        stderr: 'ignore',
                        stdout: 'ignore',
                    }
                );
                await child.exited;
            }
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
        stdout: 'pipe',
    });
    const [exitCode, stderr, stdout] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
        new Response(child.stdout).text(),
    ]);
    signal.throwIfAborted();
    if (exitCode !== 0) {
        const detail = stderr.trim();
        throw new Error(
            detail
                ? `Could not select this Agent’s tab. Open a new tab before retrying: ${detail}`
                : 'Could not select this Agent’s tab. Open a new tab before retrying.'
        );
    }
    return stdout;
}
