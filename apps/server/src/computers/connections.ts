import type {
    AgentCommand,
    AgentSkillFileRequest,
    AgentSkillFileResult,
    AgentSkillImportResult,
    AgentWorkspaceRequest,
    AgentWorkspaceResult,
    BrowserRequest,
    BrowserResult,
    ComputerDiskStatus,
    ComputerUpdatePhase,
    DevServer,
    DevServerStopAnswer,
    RepoFolderAnswer,
    RepoFolderOperation,
    ReportedCheckout,
    SignedComputerRelease,
} from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import type { DeliveryTransport } from '../agent-delivery/delivery.ts';
import { AppBrowsers } from '../server-browser/app-browsers.ts';
import { appTarget } from '../server-browser/browser-target.ts';
import { AgentReplyOffice } from './agent-reply-office.ts';
import { AgentReports } from './agent-reports.ts';
import { BrowserReplyOffice } from './browser-reply-office.ts';
import { ComputerReplies } from './computer-replies.ts';
import { HostSkillFileReplies } from './host-skill-file-replies.ts';
import { InventoryRefreshReplies } from './inventory-refresh-replies.ts';
import { LiveScreens } from './live-screens.ts';
import { RuntimeSettingsSends } from './runtime-settings-sends.ts';
import { SecretsReplyOffice } from './secrets-reply-office.ts';

interface AttachedComputer {
    disconnect?(reason: string): void;
    diskStatus?: ComputerDiskStatus | null;
    isOpen?(): boolean;
    ordinary: boolean;
    probe?(): Promise<boolean>;
    send(frame: unknown): void;
    serverId: string;
    updatePhase: ComputerUpdatePhase;
}

const endingFrameTypes: ReadonlySet<AgentCommand['type']> = new Set([
    'agent-fence',
    'invoke-cancel',
    'invoke-result-ack',
    'process-exit-ack',
    'stop',
]);

export class ComputerConnections implements DeliveryTransport {
    readonly appBrowsers = new AppBrowsers();
    readonly devServers = new AgentReports<DevServer>();
    readonly devServerStops: ComputerReplies<DevServer, DevServerStopAnswer>;
    readonly hostSkillFiles: HostSkillFileReplies;
    readonly inventoryRefresh: InventoryRefreshReplies;
    readonly repoFolders: ComputerReplies<RepoFolderOperation, RepoFolderAnswer>;
    readonly runtimeSettings = new RuntimeSettingsSends(this);
    readonly screens = new LiveScreens((computerId, frame) => this.send(computerId, frame));
    readonly secrets: SecretsReplyOffice;
    readonly taskCheckouts = new AgentReports<ReportedCheckout>();
    private readonly attached = new Map<string, AttachedComputer>();
    private readonly agentReplies: AgentReplyOffice;
    private readonly browserReplies: BrowserReplyOffice;

    constructor(runtime: EffectRuntime<never>) {
        const send = (computerId: string, frame: AgentCommand) => this.send(computerId, frame);
        this.devServerStops = new ComputerReplies({
            frame: (request) => ({ ...request, type: 'dev-server-stop' }),
            runtime,
            send,
        });
        this.hostSkillFiles = new HostSkillFileReplies({ runtime, send });
        this.inventoryRefresh = new InventoryRefreshReplies({ runtime, send });
        this.repoFolders = new ComputerReplies({
            frame: (request) => ({ ...request, type: 'repo-folder-request' }),
            runtime,
            send,
        });
        this.agentReplies = new AgentReplyOffice({ runtime, send });
        this.browserReplies = new BrowserReplyOffice({ runtime, send });
        this.secrets = new SecretsReplyOffice({ runtime, send });
    }

    register(computerId: string, computer: AttachedComputer) {
        this.attached.set(computerId, computer);
    }

    unregister(computerId: string) {
        this.screens.disconnect(computerId);
        this.devServers.forget(computerId);
        this.devServerStops.disconnect(computerId);
        this.hostSkillFiles.disconnect(computerId);
        this.inventoryRefresh.disconnect(computerId);
        this.repoFolders.disconnect(computerId);
        this.attached.delete(computerId);
        this.agentReplies.disconnect(computerId);
        this.browserReplies.disconnect(computerId);
        this.secrets.disconnect(computerId);
    }

    disconnectComputer(computerId: string) {
        this.taskCheckouts.forget(computerId);
        const computer = this.attached.get(computerId);
        if (!computer) {
            return false;
        }
        this.unregister(computerId);
        closeAttachment(computer, 'Computer removed');
        return true;
    }

    reportDisk(computerId: string, disk: ComputerDiskStatus | null) {
        const computer = this.live(computerId);
        if (
            !computer ||
            (computer.diskStatus?.availableBytes === disk?.availableBytes &&
                computer.diskStatus?.totalBytes === disk?.totalBytes)
        ) {
            return false;
        }
        computer.diskStatus = disk;
        return true;
    }

    diskStatus(computerId: string) {
        return this.live(computerId)?.diskStatus ?? null;
    }

    isOnline(computerId: string) {
        const computer = this.live(computerId);
        return Boolean(
            computer?.ordinary && !['installing', 'restarting'].includes(computer.updatePhase)
        );
    }

    hasAttachment(computerId: string) {
        return this.live(computerId) !== null;
    }

    async probe(computerId: string) {
        const computer = this.live(computerId);
        if (!computer) {
            return false;
        }
        return (await computer.probe?.()) ?? true;
    }

    cleanupServer(serverId: string) {
        this.taskCheckouts.forgetServer(serverId);
        let sent = 0;
        for (const [computerId, computer] of this.attached) {
            if (computer.serverId !== serverId) {
                continue;
            }
            this.unregister(computerId);
            if (sendServerDeletion(computer)) {
                sent += 1;
            }
            closeAttachment(computer, 'Server deleted');
        }
        return sent;
    }

    sendToServer(serverId: string, frame: AgentCommand) {
        let sent = 0;
        for (const [computerId, computer] of this.attached) {
            if (computer.serverId === serverId && this.send(computerId, frame)) {
                sent += 1;
            }
        }
        return sent;
    }

    send(computerId: string, frame: AgentCommand) {
        if (frame.type === 'invoke-cancel' && appTarget(computerId)) {
            this.appBrowsers.cancel(computerId, frame.invocationId);
            return true;
        }
        const computer = this.live(computerId);
        if (
            !(computer?.ordinary && (endingFrameTypes.has(frame.type) || this.isOnline(computerId)))
        ) {
            return false;
        }
        computer.send(frame);
        return true;
    }

    requestSkillImport(computerId: string, input: { agentId: string; sourceId: string }) {
        return this.agentReplies.requestSkillImport(computerId, input);
    }

    acceptSkillImport(computerId: string, result: AgentSkillImportResult) {
        return this.agentReplies.acceptSkillImport(computerId, result);
    }

    requestSkillFile(
        computerId: string,
        input: {
            agentId: string;
            operation: AgentSkillFileRequest['operation'];
        }
    ) {
        return this.agentReplies.requestSkillFile(computerId, input);
    }

    acceptSkillFileResult(computerId: string, result: AgentSkillFileResult) {
        return this.agentReplies.acceptSkillFile(computerId, result);
    }

    requestWorkspace(
        computerId: string,
        input: {
            agentId: string;
            operation: AgentWorkspaceRequest['operation'];
        }
    ) {
        return this.agentReplies.requestWorkspace(computerId, input);
    }

    acceptWorkspaceResult(computerId: string, result: AgentWorkspaceResult) {
        return this.agentReplies.acceptWorkspace(computerId, result);
    }

    requestBrowser(computerId: string, operation: BrowserRequest['operation']) {
        return this.browserReplies.request(computerId, operation);
    }

    acceptBrowserResult(computerId: string, result: BrowserResult) {
        return this.browserReplies.accept(computerId, result);
    }

    setUpdatePhase(computerId: string, updatePhase: ComputerUpdatePhase) {
        const computer = this.attached.get(computerId);
        if (computer) {
            computer.updatePhase = updatePhase;
        }
    }

    sendUpdate(computerId: string, release: SignedComputerRelease) {
        const computer = this.live(computerId);
        if (!computer) {
            return false;
        }
        computer.send({ release, type: 'update' });
        return true;
    }

    private live(computerId: string) {
        const computer = this.attached.get(computerId);
        if (!computer || computer.isOpen?.() === false) {
            return null;
        }
        return computer;
    }
}

function sendServerDeletion(computer: AttachedComputer) {
    try {
        computer.send({ type: 'server-delete' });
        return true;
    } catch {
        return false;
    }
}

function closeAttachment(computer: AttachedComputer, reason: string) {
    try {
        computer.disconnect?.(reason);
    } catch {
        return;
    }
}
