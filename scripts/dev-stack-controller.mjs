import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import readline from 'node:readline';
import {
    shutdownTimeoutMs,
    signalChildProcessGroup,
    waitForChildShutdown,
} from './dev-stack-processes.mjs';
import {
    createDevStackConfig,
    isDesktopMode,
    isSuppressedStartupLine,
    startupEventPrefix,
    stripAnsi,
} from './dev-stack-shared.mjs';
import { signalAllProcesses, stopInShutdownOrder } from './dev-stack-shutdown-order.mjs';
import { startDevStack } from './dev-stack-start.mjs';
import { isStartupComplete } from './dev-stack-startup.mjs';
export class DevStackController extends EventEmitter {
    constructor({ mode, ports, repositoryRoot, spawnImpl = spawn, watch = true }) {
        super();
        this.mode = mode;
        this.watch = watch;
        this.ports = ports;
        this.repositoryRoot = repositoryRoot;
        this.spawnImpl = spawnImpl;
        this.processes = new Map();
        this.backgroundProcesses = new Set();
        this.expectedProcessStops = new Set();
        this.isStopping = false;
        this.isSteadyState = false;
        this.stopPromise = null;
        this.snapshot = this.createInitialSnapshot();
    }

    createInitialSnapshot() {
        const isDesktop = isDesktopMode(this.mode);

        return {
            config: createDevStackConfig({
                mode: this.mode,
                ports: this.ports,
                repositoryRoot: this.repositoryRoot,
            }),
            phase: 'starting',
            logs: [],
            processes: {
                computer: { status: 'waiting' },
                desktop: { status: isDesktop ? 'waiting' : 'disabled' },
                haus: { status: 'waiting' },
                postgres: { status: 'waiting' },
                runner: { status: 'waiting' },
                storage: { status: 'waiting' },
                website: { status: this.mode === 'headless' ? 'disabled' : 'waiting' },
            },
            staleCleanupCount: 0,
        };
    }

    getSnapshot() {
        return this.snapshot;
    }

    update(mutator) {
        mutator(this.snapshot);
        this.emit('update', this.snapshot);
        this.maybeEnterSteadyState();
    }

    addLog(source, line) {
        if (!line || isSuppressedStartupLine(source, line)) {
            return;
        }

        const entry = { line, source };
        this.update((snapshot) => {
            snapshot.logs = [...snapshot.logs, entry].slice(-40);
        });
        this.emit('log', entry);
    }

    parseOutputLine(source, line) {
        const normalizedLine = stripAnsi(line);

        if (source === 'desktop' && /Running `.*haus-desktop`/u.test(normalizedLine)) {
            this.addLog(source, normalizedLine);
            this.update((snapshot) => {
                snapshot.processes.desktop.status = 'running';
            });
            return;
        }

        if (normalizedLine.startsWith(startupEventPrefix)) {
            try {
                const event = JSON.parse(normalizedLine.slice(startupEventPrefix.length));
                this.addLog(source, event.payload?.message ?? event.type);
            } catch {
                this.addLog(source, normalizedLine);
            }
            return;
        }

        this.addLog(source, normalizedLine);
    }

    attachProcessOutput(source, child) {
        const attach = (stream) => {
            if (!stream) {
                return;
            }

            const reader = readline.createInterface({ input: stream });
            reader.on('line', (line) => {
                this.parseOutputLine(source, line);
            });
        };

        attach(child.stdout);
        attach(child.stderr);
    }

    spawnProcess(source, executable, args = [], options = {}) {
        this.update((snapshot) => {
            snapshot.processes[source].status = 'starting';
        });

        const child = this.spawnImpl(executable, args, {
            cwd: options.cwd ?? this.repositoryRoot,
            detached: true,
            env: options.env ?? process.env,
            shell: false,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        this.processes.set(source, child);
        this.attachProcessOutput(source, child);

        child.on('exit', (code, signal) => {
            if (this.expectedProcessStops.delete(source)) {
                return;
            }
            if (!this.isStopping) {
                this.update((snapshot) => {
                    snapshot.processes[source].status = code === 0 ? 'stopped' : 'error';
                });
                this.addLog(source, `process exited (${signal ?? code ?? 'unknown'})`);
                void this.stop(code ?? 1);
            }
        });

        child.on('error', (error) => {
            this.update((snapshot) => {
                snapshot.processes[source].status = 'error';
            });
            this.addLog(source, error.message);
            void this.stop(1);
        });

        return child;
    }

    spawnBackgroundProcess(source, command, env = process.env) {
        const child = this.spawnImpl(command, {
            cwd: this.repositoryRoot,
            detached: true,
            env,
            shell: true,
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        this.attachProcessOutput(source, child);
        this.backgroundProcesses.add(child);

        return new Promise((resolve) => {
            child.on('exit', (code, signal) => {
                this.backgroundProcesses.delete(child);
                if (code !== 0 && !this.isStopping) {
                    this.addLog(source, `prebuild exited (${signal ?? code ?? 'unknown'})`);
                }
                resolve(code === 0);
            });

            child.on('error', (error) => {
                this.backgroundProcesses.delete(child);
                if (!this.isStopping) {
                    this.addLog(source, error.message);
                }
                resolve(false);
            });
        });
    }

    start() {
        return startDevStack(this);
    }

    async stop(exitCode = 0, options = {}) {
        if (this.stopPromise) {
            if (options.force) {
                this.signalManagedProcesses('SIGTERM');
            }
            return this.stopPromise;
        }
        this.isStopping = true;

        this.stopPromise = (async () => {
            const shutdownSignal = options.signal ?? 'SIGTERM';
            this.addLog(
                'haus',
                options.signal ? `shutdown requested (${options.signal})` : 'shutdown requested'
            );
            this.update((snapshot) => {
                snapshot.phase = 'stopping';
            });

            this.signalBackgroundProcesses(shutdownSignal);
            await stopInShutdownOrder({
                processes: this.processes,
                signal: shutdownSignal,
                signalProcess: signalChildProcessGroup,
                stopProcess: (source) => this.stopProcess(source, { signaled: true }),
            });
            this.emit('exit', exitCode);
        })();

        return this.stopPromise;
    }

    signalManagedProcesses(signal) {
        signalAllProcesses(this.processes, signal, signalChildProcessGroup);
        this.signalBackgroundProcesses(signal);
    }

    signalBackgroundProcesses(signal) {
        for (const child of this.backgroundProcesses) {
            signalChildProcessGroup(child, signal);
        }
    }

    async stopProcess(source, options = {}) {
        const child = this.processes.get(source);

        if (!child) {
            return;
        }

        this.update((snapshot) => {
            snapshot.processes[source].status = 'stopping';
        });
        this.addLog(source, 'stopping');

        if (options.expected) {
            this.expectedProcessStops.add(source);
        }

        const stopped = await waitForChildShutdown(
            child,
            options.signaled
                ? undefined
                : () => {
                      signalChildProcessGroup(child, 'SIGTERM');
                  }
        );
        this.expectedProcessStops.delete(source);

        if (!stopped) {
            this.addLog(
                source,
                `shutdown timed out after ${Math.round(shutdownTimeoutMs / 1000)}s; killing`
            );
            signalChildProcessGroup(child, 'SIGKILL');
            await waitForChildShutdown(child);
        }

        this.processes.delete(source);
        this.update((snapshot) => {
            snapshot.processes[source].status = 'stopped';
        });
    }

    maybeEnterSteadyState() {
        if (this.isSteadyState || !isStartupComplete(this.snapshot)) {
            return;
        }

        this.isSteadyState = true;
        this.update((snapshot) => {
            snapshot.phase = 'running';
        });
        this.emit('steady');
    }
}

export { createDesktopDevEnvironment } from './dev-stack-server-environment.mjs';
