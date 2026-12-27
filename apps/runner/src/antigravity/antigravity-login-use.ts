import type { RunnerModelConnection } from '@haus/api';
import { SessionFailureError } from '../turn/turn-failure.ts';
import type { AcpClient } from './acp-client.ts';
import { antigravityRefusal } from './antigravity-account.ts';

export class AntigravityLoginUse {
    private readonly holds = new Set<AntigravityLoginHold>();

    constructor(private readonly isConnected: (connectionId: string) => boolean) {}

    hold(connection: RunnerModelConnection) {
        const hold = new AntigravityLoginHold(connection);
        this.holds.add(hold);
        void hold.released.then(() => this.holds.delete(hold));
        return hold;
    }

    async leave(loginId: string) {
        const using = [...this.holds].filter(({ connection: { credential } }) =>
            credential.kind === 'antigravity-login' ? credential.loginId === loginId : false
        );
        for (const hold of using) {
            hold.leave(this.isConnected(hold.connection.id) ? 'once-idle' : 'now');
        }
        await Promise.all(using.map((hold) => hold.released));
    }
}

export class AntigravityLoginHold {
    private readonly ended = Promise.withResolvers<void>();
    private client: AcpClient | null = null;
    private isIdle = false;
    private leaving: 'now' | 'once-idle' | null = null;

    constructor(readonly connection: RunnerModelConnection) {}

    get released() {
        return this.ended.promise;
    }

    release() {
        this.ended.resolve();
    }

    started(client: AcpClient) {
        this.client = client;
        void client.exited.then(() => this.release());
        this.closeIfDue();
    }

    working() {
        this.isIdle = false;
    }

    idle() {
        this.isIdle = true;
        this.closeIfDue();
    }

    leave(when: 'now' | 'once-idle') {
        this.leaving = this.leaving === 'now' ? 'now' : when;
        this.closeIfDue();
    }

    private closeIfDue() {
        if (this.leaving === 'now' || (this.leaving && this.isIdle)) {
            void this.client?.close(new SessionFailureError(antigravityRefusal(this.connection)));
        }
    }
}
