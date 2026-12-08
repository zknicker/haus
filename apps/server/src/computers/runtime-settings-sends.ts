import type { AgentCommand, ServerRuntimeSettingsCommand } from '@haus/api';

type ReadSettings = () => Promise<ServerRuntimeSettingsCommand>;

interface SettingsTransport {
    send(computerId: string, frame: AgentCommand): boolean;
    sendToServer(serverId: string, frame: AgentCommand): number;
}

export class RuntimeSettingsSends {
    private readonly queues = new Map<string, Promise<void>>();

    constructor(private readonly transport: SettingsTransport) {}

    attached(serverId: string, computerId: string, read: ReadSettings): Promise<void> {
        return this.enqueue(serverId, async () => {
            const settings = await read();
            if (settings.idleCompaction) {
                this.transport.send(computerId, settings);
            }
        });
    }

    changed(serverId: string, read: ReadSettings): Promise<void> {
        return this.enqueue(serverId, async () => {
            this.transport.sendToServer(serverId, await read());
        });
    }

    private enqueue(serverId: string, job: () => Promise<void>): Promise<void> {
        const run = (this.queues.get(serverId) ?? Promise.resolve()).then(job);
        const settled = run.then(
            () => undefined,
            () => undefined
        );
        this.queues.set(serverId, settled);
        void settled.then(() => {
            if (this.queues.get(serverId) === settled) {
                this.queues.delete(serverId);
            }
        });
        return run;
    }
}
