import { Duration, Effect, type Exit, Option, Ref, Scope } from 'effect';
import type { FastifyInstance } from 'fastify';
import type { startComputerAttachmentSocket } from './computers/socket.ts';
import type { startHausWebSocketServer } from './haus-api/ws.ts';
import type { HausConnection } from './postgres/connection.ts';
import type { ServerRecurringWork } from './recurring-work.ts';
import type { startRunnerSocket } from './runner/socket.ts';
import type { McpRuntime } from './server-mcp/runtime.ts';
import type { ServerPostCommitWork } from './server-post-commit-work.ts';
import type { startVoiceSocket } from './voice/voice-socket.ts';

export interface HausServerShutdownResources {
    broadcastReconnectNotification(): void;
    closeComputerSocket(): Promise<void> | void;
    closeDatabase(): Promise<void>;
    closeFastify(): Promise<void>;
    closeHostedMcps(): Promise<void>;
    closeHttpConnections(): void;
    closeMcpClients(): Promise<void>;
    closePostCommitWork(): Promise<void>;
    closeRecurringWork(): Promise<void>;
    closeWebSocketServer(): Promise<void> | void;
}

export interface HausServerHandles {
    app: FastifyInstance | null;
    computerSocket: ReturnType<typeof startComputerAttachmentSocket> | null;
    haus: HausConnection | null;
    mcpRuntime: McpRuntime | null;
    postCommitWork: ServerPostCommitWork | null;
    recurringWork: ServerRecurringWork | null;
    runnerSocket: ReturnType<typeof startRunnerSocket> | null;
    voiceSocket: ReturnType<typeof startVoiceSocket> | null;
    webSocketServer: ReturnType<typeof startHausWebSocketServer> | null;
}

export function emptyHausServerHandles() {
    const handles: HausServerHandles = {
        app: null,
        computerSocket: null,
        haus: null,
        mcpRuntime: null,
        postCommitWork: null,
        recurringWork: null,
        runnerSocket: null,
        voiceSocket: null,
        webSocketServer: null,
    };
    return handles;
}

export function hausServerShutdownResources(
    handles: HausServerHandles,
    closeHostedMcps: () => Promise<void>
) {
    return {
        broadcastReconnectNotification: () =>
            handles.webSocketServer?.broadcastReconnectNotification(),
        closeComputerSocket: () => {
            handles.runnerSocket?.close();
            handles.computerSocket?.close();
        },
        closeDatabase: async () => {
            await handles.haus?.close();
        },
        closeFastify: async () => {
            await handles.app?.close();
        },
        closeHostedMcps,
        closeHttpConnections: () => handles.app?.server.closeAllConnections(),
        closeMcpClients: async () => {
            await handles.mcpRuntime?.close();
        },
        closePostCommitWork: async () => {
            await handles.postCommitWork?.close();
        },
        closeRecurringWork: async () => {
            await handles.recurringWork?.close();
        },
        closeWebSocketServer: async () => {
            await handles.voiceSocket?.close();
            handles.webSocketServer?.close();
        },
    } satisfies HausServerShutdownResources;
}

export interface HausServerShutdownOptions {
    log?(line: string): void;
    stepTimeoutMs?: number;
}

export interface HausServerShutdown {
    close(
        scope: Scope.CloseableScope,
        exit: Exit.Exit<unknown, unknown>
    ): Effect.Effect<void, unknown>;
    register(resources: HausServerShutdownResources): Effect.Effect<void, never, Scope.Scope>;
    step(
        name: string,
        run: () => Promise<void> | void,
        options?: ShutdownStepOptions
    ): Effect.Effect<void, never, Scope.Scope>;
}

export interface ShutdownStepOptions {
    timeoutMs?: number;
}

export const shutdownStepTimeoutMs = 5000;
const mcpClientsStepTimeoutMs = 6000;
const slowStepMs = 250;

type StepNotice = 'info' | 'quiet' | 'warning';

export function makeHausServerShutdown(options: HausServerShutdownOptions = {}) {
    const log = (line: string, level: 'info' | 'warning' = 'info') => {
        if (options.log) {
            return Effect.sync(() => options.log?.(line));
        }
        return level === 'warning' ? Effect.logWarning(line) : Effect.logInfo(line);
    };
    const defaultTimeoutMs = options.stepTimeoutMs ?? shutdownStepTimeoutMs;
    const finished: string[] = [];
    return Ref.make<Option.Option<unknown>>(Option.none()).pipe(
        Effect.map((firstFailure) => {
            const step: HausServerShutdown['step'] = (name, run, stepOptions) =>
                Effect.addFinalizer(() =>
                    runStep(
                        name,
                        run,
                        Duration.millis(stepOptions?.timeoutMs ?? defaultTimeoutMs),
                        (line, notice) =>
                            Effect.suspend(() => {
                                finished.push(line);
                                return notice === 'quiet'
                                    ? Effect.void
                                    : log(`[haus] shutdown ${line}`, notice);
                            })
                    ).pipe(
                        Effect.catchAll((failure) =>
                            Ref.update(firstFailure, (current) =>
                                Option.isSome(current) ? current : Option.some(failure)
                            )
                        )
                    )
                );
            const shutdown: HausServerShutdown = {
                close: (scope, exit) =>
                    Effect.gen(function* () {
                        yield* Scope.close(scope, exit);
                        yield* log(`[haus] shutdown steps: ${finished.join(', ')}`);
                        const failure = yield* Ref.get(firstFailure);
                        if (Option.isSome(failure)) {
                            return yield* Effect.fail(failure.value);
                        }
                    }),
                register: (resources) =>
                    Effect.gen(function* () {
                        for (const [name, run, stepOptions] of shutdownSteps(resources)) {
                            yield* step(name, run, stepOptions);
                        }
                    }),
                step,
            };
            return shutdown;
        })
    );
}

function runStep(
    name: string,
    run: () => Promise<void> | void,
    timeout: Duration.Duration,
    record: (line: string, notice: StepNotice) => Effect.Effect<void>
) {
    return Effect.suspend(() => {
        const startedAt = performance.now();
        const elapsedMs = () => Math.round(performance.now() - startedAt);
        return Effect.interruptible(
            Effect.tryPromise({
                catch: (cause) => cause,
                try: () => Promise.resolve().then(run),
            })
        ).pipe(
            Effect.timeoutFail({
                duration: timeout,
                onTimeout: () => new Error(`Server shutdown step ${name} still pending; skipped`),
            }),
            Effect.tap(() =>
                Effect.suspend(() => {
                    const ms = elapsedMs();
                    return record(`${name} ${ms}ms`, ms >= slowStepMs ? 'info' : 'quiet');
                })
            ),
            Effect.tapError((failure) =>
                Effect.suspend(() =>
                    record(`${name} failed after ${elapsedMs()}ms: ${describe(failure)}`, 'warning')
                )
            )
        );
    });
}

function describe(failure: unknown) {
    return failure instanceof Error ? failure.message : String(failure);
}

function shutdownSteps(resources: HausServerShutdownResources) {
    return [
        ['database', () => resources.closeDatabase()],
        ['post-commit-work', () => resources.closePostCommitWork()],
        ['fastify', () => resources.closeFastify()],
        ['hosted-mcps', () => resources.closeHostedMcps()],
        ['mcp-clients', () => resources.closeMcpClients(), { timeoutMs: mcpClientsStepTimeoutMs }],
        ['computer-socket', () => resources.closeComputerSocket()],
        ['http-connections', () => resources.closeHttpConnections()],
        ['websocket-server', () => resources.closeWebSocketServer()],
        ['recurring-work', () => resources.closeRecurringWork()],
        ['reconnect-broadcast', () => resources.broadcastReconnectNotification()],
    ] satisfies ReadonlyArray<readonly [string, () => Promise<void> | void, ShutdownStepOptions?]>;
}
