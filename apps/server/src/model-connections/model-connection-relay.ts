import type {
    RunnerConnectionCapacityFrame,
    RunnerConnectionCredentialFrame,
    RunnerConnectionStatusFrame,
    RunnerInventoryFrame,
} from '@haus/api';
import type { RunnerWire } from '../agent-delivery/loop-host.ts';
import type { HausServerApplicationOptions } from '../haus-server-options.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { serversTable } from '../postgres/schema.ts';
import { modelConnectionsUpdatedTopic } from '../realtime/topics.ts';
import type { SecretsKey } from '../secrets/sealed-secret.ts';
import type { AgentModelCatalog } from '../server-agents/agent-model-catalog.ts';
import {
    readAntigravityLoginIds,
    readRunnerConnections,
    recordConnectionCapacity,
    recordConnectionStatus,
    storeRotatedCredential,
} from './runner-connection-store.ts';
import { type RunnerSignInFrame, SignInRelay } from './sign-in-relay.ts';

export type RunnerConnectionFrame =
    | RunnerConnectionCapacityFrame
    | RunnerConnectionCredentialFrame
    | RunnerConnectionStatusFrame
    | RunnerSignInFrame;

export class ModelConnectionRelay {
    private afterChange: (() => Promise<void>) | null = null;
    private reportedMissingKey = false;
    private snapshots = Promise.resolve();

    readonly catalog: AgentModelCatalog;
    readonly secretsKey: SecretsKey | null;
    readonly signIns: SignInRelay;

    constructor(
        private readonly db: HausDatabase,
        private readonly runner: RunnerWire & { readonly inventory: RunnerInventoryFrame | null },
        settings: Pick<HausServerApplicationOptions, 'secretsKey'>
    ) {
        this.catalog = { kind: 'runner', runtimes: () => runner.inventory?.runtimes ?? null };
        this.secretsKey = settings.secretsKey ?? null;
        this.signIns = new SignInRelay(db, runner, this.secretsKey, (serverId) =>
            this.connectionsChanged(serverId)
        );
    }

    async connectionsChanged(serverId: string) {
        modelConnectionsUpdatedTopic.announce({ serverId });
        await this.sendSnapshot();
        if (this.runner.inventory) {
            await this.afterChange?.();
        }
    }

    whenChanged(listener: () => Promise<void>) {
        this.afterChange = listener;
    }

    async runnerAttached() {
        this.runnerLost();
        await this.sendSnapshot();
    }

    async modelsReported() {
        for (const { serverId } of await this.db
            .select({ serverId: serversTable.id })
            .from(serversTable)) {
            modelConnectionsUpdatedTopic.announce({ serverId });
        }
    }

    runnerLost() {
        this.signIns.runnerLost();
    }

    async ingest(frame: RunnerConnectionFrame) {
        switch (frame.type) {
            case 'runner-connection-capacity':
                this.announce(await recordConnectionCapacity(this.db, frame));
                return;
            case 'runner-connection-credential':
                await this.storeCredential(frame);
                return;
            case 'runner-connection-status':
                this.announce(await recordConnectionStatus(this.db, frame));
                return;
            default:
                await this.signIns.ingest(frame);
        }
    }

    // WARNING: one at a time; a login list sent after a newer one would delete the newer login.
    sendSnapshot() {
        const sent = this.snapshots.then(() => this.sendCurrentSnapshot());
        this.snapshots = sent.catch(() => undefined);
        return sent;
    }

    private async sendCurrentSnapshot() {
        if (!this.runner.isOnline()) {
            return;
        }
        if (!this.secretsKey) {
            if (!this.reportedMissingKey) {
                this.reportedMissingKey = true;
                console.warn('[haus] no HAUS_SECRETS_KEY: the runner gets no model connections');
            }
            this.runner.send({ connections: [], type: 'runner-model-connections' });
            return;
        }
        const unfinishedIds = this.signIns.unfinishedIds();
        const connections = await readRunnerConnections(this.db, this.secretsKey);
        if (!this.runner.understands('antigravity-login')) {
            this.runner.send({
                connections: connections.filter(
                    ({ credential }) => credential.kind !== 'antigravity-login'
                ),
                type: 'runner-model-connections',
            });
            return;
        }
        this.runner.send({ connections, type: 'runner-model-connections' });
        const loginIds = await readAntigravityLoginIds(this.db, this.secretsKey);
        if (loginIds) {
            this.runner.send({
                loginIds: [...new Set([...unfinishedIds, ...loginIds])],
                type: 'runner-antigravity-logins',
            });
        }
    }

    private async storeCredential(frame: RunnerConnectionCredentialFrame) {
        const ack = { connectionId: frame.connectionId, rotationId: frame.rotationId };
        let stored: Awaited<ReturnType<typeof storeRotatedCredential>>;
        try {
            stored = await storeRotatedCredential(this.db, this.secretsKey, frame);
        } catch (error) {
            console.error(`[haus] rotated credential for ${frame.connectionId} not stored`, error);
            this.runner.send({
                ...ack,
                credentialVersion: frame.baseVersion,
                result: 'failed',
                type: 'runner-connection-credential-ack',
            });
            return;
        }
        this.runner.send({
            ...ack,
            credentialVersion: stored.credentialVersion,
            result: stored.result,
            type: 'runner-connection-credential-ack',
        });
        this.announce(stored.result === 'stored' ? stored.serverId : null);
        await this.sendSnapshot();
    }

    private announce(serverId: string | null) {
        if (serverId) {
            modelConnectionsUpdatedTopic.announce({ serverId });
        }
    }
}
