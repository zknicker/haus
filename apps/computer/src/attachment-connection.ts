import { arch, platform } from 'node:os';
import { join } from 'node:path';
import { liveSetupCommandSchema } from '@haus/api';
import * as commandFrames from './agent-command-frames.ts';
import { handleAttachmentAgentFrame } from './attachment-agent-frames.ts';
import { AttachmentConnectionWork } from './attachment-connection-work.ts';
import type { AttachmentConnectionOutcome } from './attachment-daemon-loop.ts';
import { AttachmentDaemonWork } from './attachment-daemon-work.ts';
import { restartAfterUpdate } from './attachment-daemons.ts';
import { type AttachmentHeartbeat, startAttachmentHeartbeat } from './attachment-heartbeat.ts';
import { sendSystemEventReport } from './attachment-management-reports.ts';
import { attachmentSkillImports } from './attachment-skill-imports.ts';
import { runAttachmentUpdate } from './attachment-update.ts';
import type { Attachment } from './attachment.ts';
import { reconcileComputerBrowser } from './browser/settings.ts';
import { computerVersion } from './build-identity.ts';
import { dataRoot, sendComputerReport, sendUsageReport } from './computer-cli-context.ts';
import { sendComputerDiskReport } from './computer-disk.ts';
import { readComputerName } from './computer-name.ts';
import { permissionSchedule, startComputerReportSchedule } from './computer-report-schedule.ts';
import { refreshComputerUseReport, reportStateError } from './computer-report.ts';
import type { DaemonRuntime } from './daemon-runtime.ts';
import { listAcceptedHostSkillImports } from './host-skills.ts';
import { handleInventoryRefresh } from './inventory-refresh.ts';
import { attachmentInvocations } from './invocations/attachment-invocations.ts';
import { disconnectScreen, handleLiveCommand } from './live/session.ts';
import { liveSetup } from './live/setup.ts';
import { startAgentWorktreeSweep } from './repos/agent-worktree-sweep.ts';
import { deleteServerPartition } from './server-partition-purge.ts';
import {
    computerBootstrapProtocolVersion,
    computerProtocolVersion,
    parseBootstrapAccepted,
    parseComputerHeartbeatAck,
    parseComputerHeartbeatConfiguration,
    parseComputerUpdateCommand,
} from './update-contract.ts';
import { readUpdateProgress } from './update.ts';

export async function connect(
    attachment: Attachment,
    runtime: DaemonRuntime,
    daemonWork: AttachmentDaemonWork
) {
    const browserRoot = join(dataRoot, 'servers', attachment.serverId, 'browser');
    const agentsDir = join(dataRoot, 'servers', attachment.serverId, 'agents');
    void reconcileComputerBrowser(browserRoot, runtime).catch((error) => {
        console.error(error instanceof Error ? error.message : error);
    });
    const socketUrl = new URL('/computer/attachment', attachment.serverOrigin);
    socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
    const [initialProgress, computerName] = await Promise.all([
        readUpdateProgress(dataRoot),
        readComputerName(),
    ]);
    const connectionWork = await AttachmentConnectionWork.make(runtime);
    const socket = new WebSocket(socketUrl);
    const invocations = attachmentInvocations(dataRoot, attachment, daemonWork);
    const { resettingAgents, retiredAgents } = daemonWork;
    let deleting = false;
    let deletionPromise: Promise<void> | null = null;
    let detachSender: () => void = () => undefined;
    const sendFrame = (frame: unknown) => daemonWork.send(frame);
    const trackWriter = <Result>(operation: Promise<Result>) => daemonWork.track(operation);
    const reportComputer = (recheckAuthentication = false) =>
        sendComputerReport(sendFrame, attachment.serverId, computerName, recheckAuthentication);
    const { acceptSkillImport, applyAcceptedSkillImport } = attachmentSkillImports(
        dataRoot,
        attachment.serverId,
        sendFrame,
        reportComputer
    );
    let lastProgress = JSON.stringify(initialProgress);
    let heartbeat: AttachmentHeartbeat | null = null;
    const permissions = permissionSchedule(() =>
        trackWriter(
            refreshComputerUseReport({
                computerName,
                dataRoot,
                send: sendFrame,
                serverId: attachment.serverId,
            })
        )
    );
    let reportLoopsStarted = false;
    connectionWork.startLoop(
        500,
        async () => {
            const update = await readUpdateProgress(dataRoot);
            const serialized = JSON.stringify(update);
            if (serialized === lastProgress || socket.readyState !== WebSocket.OPEN) {
                return;
            }
            lastProgress = serialized;
            sendFrame({ type: 'update-progress', update });
        },
        reportStateError
    );
    let opened = false;
    return await new Promise<AttachmentConnectionOutcome>((resolve) => {
        socket.addEventListener('close', () => {
            disconnectScreen(attachment.serverId);
            invocations.disconnected();
            detachSender();
            heartbeat?.dispose();
            void Promise.allSettled([
                connectionWork.close(),
                deletionPromise ?? Promise.resolve(),
            ]).finally(() => {
                resolve({ connected: opened, deleted: deleting });
            });
        });
        socket.addEventListener('error', () => {
            heartbeat?.dispose();
        });
        const handleMessage = (event: MessageEvent) => {
            const frame = JSON.parse(String(event.data)) as { type?: string };
            const heartbeatConfiguration = parseComputerHeartbeatConfiguration(frame);
            if (heartbeatConfiguration) {
                heartbeat?.dispose();
                heartbeat = startAttachmentHeartbeat({
                    configuration: heartbeatConfiguration,
                    onTimeout: () => undefined,
                    runtime,
                    socket,
                });
                return;
            }
            const heartbeatAck = parseComputerHeartbeatAck(frame);
            if (heartbeatAck) {
                heartbeat?.acceptAck(heartbeatAck.id);
                return;
            }
            if (commandFrames.parseServerDeleteCommand(frame)) {
                deleting = true;
                deletionPromise = deleteServerPartition(daemonWork, {
                    dataRoot,
                    serverId: attachment.serverId,
                }).catch((error) => {
                    console.error(error instanceof Error ? error.message : error);
                });
                socket.close();
                return;
            }
            if (deleting) {
                return;
            }
            if (frame.type === 'live-setup' && process.platform === 'darwin') {
                const command = liveSetupCommandSchema.safeParse(frame);
                if (command.success) {
                    void trackWriter(
                        liveSetup
                            .request(command.data.action, reportComputer)
                            .catch(reportStateError)
                    );
                }
                return;
            }
            if (frame.type === 'live-command') {
                handleLiveCommand(frame, {
                    browserRoot,
                    ownsDevServer: invocations.ownsDevServer,
                    serverId: attachment.serverId,
                    send: (result) =>
                        (result.event.kind !== 'frame' || socket.bufferedAmount < 4_000_000) &&
                        sendFrame(result),
                });
                return;
            }
            const bootstrap = parseBootstrapAccepted(frame);
            if (bootstrap) {
                sendFrame({ type: 'heartbeat-negotiate' });
                if (bootstrap.mode === 'ordinary') {
                    invocations.connected();
                    const initialReport = Promise.resolve().then(async () => {
                        await Promise.all([
                            sendComputerReport(sendFrame, attachment.serverId, computerName, true),
                            sendSystemEventReport(dataRoot, sendFrame, attachment.serverId),
                            sendComputerDiskReport(dataRoot, sendFrame),
                        ]);
                        const acceptedImports = await listAcceptedHostSkillImports(
                            dataRoot,
                            attachment.serverId
                        );
                        for (const record of acceptedImports) {
                            await applyAcceptedSkillImport(record);
                        }
                        if (process.env.HAUS_COMPUTER_USAGE_DISABLED !== '1') {
                            await sendUsageReport(sendFrame);
                        }
                    });
                    void trackWriter(initialReport.catch(reportStateError)).finally(() => {
                        if (process.env.HAUS_COMPUTER_ONESHOT === '1') {
                            socket.close();
                        }
                    });
                    if (!reportLoopsStarted) {
                        reportLoopsStarted = true;
                        startComputerReportSchedule(
                            connectionWork,
                            dataRoot,
                            sendFrame,
                            () => trackWriter(sendUsageReport(sendFrame)),
                            permissions.tick
                        );
                    }
                    startAgentWorktreeSweep(connectionWork, {
                        dataRoot,
                        serverId: attachment.serverId,
                        track: trackWriter,
                    });
                    return;
                }
                if (process.env.HAUS_COMPUTER_ONESHOT === '1') {
                    socket.close();
                }
                return;
            }
            if (permissions.receive(frame)) {
                return;
            }
            const update = parseComputerUpdateCommand(frame);
            if (
                handleInventoryRefresh(frame, {
                    send: sendFrame,
                    track: trackWriter,
                    refreshUsage: () => sendUsageReport(sendFrame, 'refresh'),
                    refreshReport: () => reportComputer(true),
                })
            ) {
                return;
            }
            if (update) {
                void runAttachmentUpdate({
                    dataRoot,
                    release: update.release,
                    restart: restartAfterUpdate,
                }).catch(console.error);
                return;
            }
            handleAttachmentAgentFrame(frame, {
                acceptSkillImport,
                agentsDir,
                browserRoot,
                invocations,
                reportComputer,
                resettingAgents,
                retiredAgents,
                runtime,
                sendFrame,
                serverId: attachment.serverId,
                trackWriter,
            });
        };
        socket.addEventListener('message', (event) => {
            if (!daemonWork.isClosing) {
                handleMessage(event);
            }
        });
        socket.addEventListener('open', () => {
            opened = true;
            detachSender = daemonWork.attachSender({
                send(frame) {
                    if (socket.readyState !== WebSocket.OPEN) {
                        return false;
                    }
                    socket.send(JSON.stringify(frame));
                    return true;
                },
            });
            void readUpdateProgress(dataRoot).then((update) => {
                lastProgress = JSON.stringify(update);
                sendFrame({
                    architecture: arch(),
                    bootstrapProtocolVersion: computerBootstrapProtocolVersion,
                    credential: attachment.credential,
                    health: 'healthy',
                    operatingSystem: platform(),
                    productVersion: computerVersion,
                    protocolVersion: computerProtocolVersion,
                    type: 'bootstrap',
                    update,
                });
            });
        });
    });
}
