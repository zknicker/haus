import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import {
    computerBootstrapHelloSchema,
    computerHeartbeatNegotiationSchema,
    computerHeartbeatSchema,
    computerProtocolVersion,
} from '@haus/api';
import { WebSocket, WebSocketServer } from 'ws';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { driveReconcileFrames } from '../agent-delivery/drive-reconcile.ts';
import { clearStartRejectedHolds } from '../agent-delivery/failure-hold.ts';
import { onAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { InvocationRouter } from '../agent-invocations/invocation-router.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    computerUpdatedTopic,
    devServersChangedTopic,
    taskCheckoutsChangedTopic,
} from '../realtime/topics.ts';
import type { ThoughtSummarizer } from '../server-agents/agent-thought-summarizer.ts';
import { createAgentThoughts } from '../server-agents/agent-thought.ts';
import { clearHausAgentState } from '../server-agents/record-haus-agent-state.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { readServerRuntimeSettingsCommand } from '../servers/server-settings.ts';
import { announceAgentReports } from './announce-agent-reports.ts';
import type { ComputerConnections } from './connections.ts';
import { ingestReport } from './ingest-report.ts';
import {
    hashComputerSecret,
    markComputerOffline,
    reportComputerHandshake,
    resolveComputerCredential,
} from './service.ts';
import {
    type ComputerSocketLivenessTiming,
    defaultComputerSocketLiveness,
    watchComputerSocketLiveness,
} from './socket-liveness.ts';

const heartbeatConfiguration = {
    intervalMs: 30_000,
    timeoutMs: 60_000,
    type: 'heartbeat-configuration',
} as const;

export function startComputerAttachmentSocket(
    server: Server,
    db: HausDatabase,
    connections: ComputerConnections,
    delivery: AgentDelivery,
    postCommitWork: ServerPostCommitWork,
    thoughtSummarizer: ThoughtSummarizer | null,
    invocations: InvocationRouter,
    liveness: ComputerSocketLivenessTiming = defaultComputerSocketLiveness
) {
    const thoughts = createAgentThoughts({ summarizer: thoughtSummarizer });
    const stopThoughtsOnSettle = onAgentLifecycle((event) => {
        if (event.phase === 'settled') {
            thoughts.endRun(event.runId);
        }
    });
    const stopDevServerEvents = announceAgentReports(
        db,
        connections.devServers,
        devServersChangedTopic,
        postCommitWork
    );
    const stopCheckoutEvents = announceAgentReports(
        db,
        connections.taskCheckouts,
        taskCheckoutsChangedTopic,
        postCommitWork
    );
    const sockets = new Map<string, WebSocket>();
    const socketServer = new WebSocketServer({ noServer: true });
    const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
        const path = new URL(request.url ?? '/', 'http://localhost').pathname;
        if (path !== '/computer/attachment') {
            return;
        }
        socketServer.handleUpgrade(request, socket, head, (connection) => {
            socketServer.emit('connection', connection);
        });
    };
    server.on('upgrade', onUpgrade);
    socketServer.on('connection', (socket) => {
        let computerId: string | null = null;
        let attachedServerId: string | null = null;
        let closed = false;
        let ordinary = false;
        let connectionGeneration: string | null = null;
        let disconnectReason: 'heartbeat-timeout' | 'socket-closed' = 'socket-closed';
        let messageQueue = Promise.resolve();
        let heartbeatTimeout: ReturnType<typeof setTimeout> | null = null;
        let offlineMarked = false;
        const reapSilentSocket = () => {
            disconnectReason = 'heartbeat-timeout';
            socket.terminate();
        };
        const socketLiveness = watchComputerSocketLiveness(socket, liveness, reapSilentSocket);
        const armHeartbeatTimeout = () => {
            if (heartbeatTimeout) {
                clearTimeout(heartbeatTimeout);
            }
            heartbeatTimeout = setTimeout(reapSilentSocket, heartbeatConfiguration.timeoutMs);
        };
        const markClosedOffline = () => {
            if (offlineMarked || !(closed && computerId && attachedServerId)) {
                return;
            }
            if (!connectionGeneration) {
                return;
            }
            offlineMarked = true;
            const closedComputerId = computerId;
            const serverId = attachedServerId;
            markComputerOffline(db, closedComputerId, connectionGeneration, disconnectReason)
                .then(() => {
                    computerUpdatedTopic.announce({
                        computerId: closedComputerId,
                        serverId,
                    });
                })
                .catch((error: unknown) => {
                    console.error('[haus] failed to mark a closed Computer offline', error);
                });
        };
        const handleHeartbeatFrame = (raw: string) => {
            if (!(computerId && attachedServerId)) {
                return false;
            }
            if (parseComputerHeartbeatNegotiation(raw)) {
                if (!closed) {
                    armHeartbeatTimeout();
                    socket.send(JSON.stringify(heartbeatConfiguration));
                }
                return true;
            }
            const heartbeat = parseComputerHeartbeat(raw);
            if (!heartbeat) {
                return false;
            }
            if (!closed) {
                socket.send(JSON.stringify({ id: heartbeat.id, type: 'heartbeat-ack' }));
                armHeartbeatTimeout();
            }
            return true;
        };
        const bootstrap = async (rawString: string) => {
            const hello = computerBootstrapHelloSchema.parse(JSON.parse(rawString));
            const resolvedComputer = await resolveComputerCredential(
                db,
                hashComputerSecret(hello.credential)
            );
            if (closed) {
                return;
            }
            if (sockets.has(resolvedComputer.id)) {
                socket.close(4409, 'A Computer may have one attachment socket.');
                return;
            }
            computerId = resolvedComputer.id;
            attachedServerId = resolvedComputer.serverId;
            sockets.set(resolvedComputer.id, socket);
            const computer = await reportComputerHandshake(db, resolvedComputer, hello);
            connectionGeneration = computer.connectionGeneration;
            if (closed) {
                markClosedOffline();
                return;
            }
            await clearHausAgentState(db, computer.id);
            if (closed) {
                return;
            }
            ordinary = hello.protocolVersion === computerProtocolVersion;
            const driveFrames =
                ordinary && delivery.route.hostOf(computer.id).kind === 'runner'
                    ? await driveReconcileFrames(db, computer.id)
                    : [];
            if (closed) {
                markClosedOffline();
                return;
            }
            connections.register(computer.id, {
                disconnect: (reason) => socket.close(4000, reason),
                ordinary,
                isOpen: () => socket.readyState === WebSocket.OPEN,
                probe: () => socketLiveness.probe(liveness.probeTimeoutMs),
                send: (frame) => socket.send(JSON.stringify(frame)),
                serverId: computer.serverId,
                updatePhase: hello.update.phase,
            });
            await invocations.computerAttaching(computer.id);
            if (closed) {
                return;
            }
            socket.send(
                JSON.stringify({
                    mode: ordinary ? 'ordinary' : 'update-required',
                    type: 'bootstrap-accepted',
                })
            );
            computerUpdatedTopic.announce({ computerId: computer.id, serverId: computer.serverId });
            if (!ordinary) {
                return;
            }
            for (const frame of driveFrames) {
                socket.send(JSON.stringify(frame));
            }
            invocations.computerAttached(computer.id);
            void connections.runtimeSettings
                .attached(computer.serverId, computer.id, () =>
                    readServerRuntimeSettingsCommand(db, computer.serverId)
                )
                .catch(() => undefined);
            void clearStartRejectedHolds(db, computer.id)
                .then(() => delivery.onComputerReconnect(computer.id))
                .catch(() => undefined);
        };
        socket.on('message', (raw) => {
            const rawString = raw.toString();
            if (handleHeartbeatFrame(rawString)) {
                return;
            }
            messageQueue = messageQueue
                .then(async () => {
                    if (computerId && attachedServerId) {
                        if (handleHeartbeatFrame(rawString)) {
                            return;
                        }
                        await ingestReport(
                            db,
                            connections,
                            delivery,
                            computerId,
                            attachedServerId,
                            ordinary,
                            rawString,
                            postCommitWork,
                            thoughts,
                            invocations
                        );
                        return;
                    }
                    try {
                        await bootstrap(rawString);
                    } catch {
                        socket.close(4403, 'Computer credential was rejected.');
                    }
                })
                .catch(() => {
                    socket.close(1011, 'Computer report failed.');
                });
        });
        socket.on('close', () => {
            closed = true;
            socketLiveness.stop();
            if (heartbeatTimeout) {
                clearTimeout(heartbeatTimeout);
            }
            if (computerId && sockets.get(computerId) === socket) {
                sockets.delete(computerId);
                connections.unregister(computerId);
            }
            markClosedOffline();
        });
    });
    return {
        close: () => {
            server.off('upgrade', onUpgrade);
            stopThoughtsOnSettle();
            stopDevServerEvents();
            stopCheckoutEvents();
            for (const socket of sockets.values()) {
                socket.close(1001, 'Server shutting down');
            }
            socketServer.close();
        },
    };
}

function parseComputerHeartbeat(raw: string) {
    try {
        const parsed = computerHeartbeatSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
    } catch {
        return null;
    }
}

function parseComputerHeartbeatNegotiation(raw: string) {
    try {
        return computerHeartbeatNegotiationSchema.safeParse(JSON.parse(raw)).success;
    } catch {
        return false;
    }
}
