import { randomBytes } from 'node:crypto';

export interface GithubInstallAttempt {
    connectionId: string;
    serverId: string;
    userId: string;
}

const installStateTtlMs = 15 * 60_000;

export class GithubInstallStates {
    private readonly attempts = new Map<string, GithubInstallAttempt & { expiresAt: number }>();

    constructor(private readonly now: () => number = Date.now) {}

    create(attempt: GithubInstallAttempt) {
        this.removeExpired();
        const state = randomBytes(32).toString('base64url');
        this.attempts.set(state, { ...attempt, expiresAt: this.now() + installStateTtlMs });
        return state;
    }

    consume(state: string) {
        const attempt = this.attempts.get(state);
        this.attempts.delete(state);
        if (!attempt || attempt.expiresAt <= this.now()) {
            return null;
        }
        return {
            connectionId: attempt.connectionId,
            serverId: attempt.serverId,
            userId: attempt.userId,
        } satisfies GithubInstallAttempt | null;
    }

    private removeExpired() {
        const now = this.now();
        for (const [state, attempt] of this.attempts) {
            if (attempt.expiresAt <= now) {
                this.attempts.delete(state);
            }
        }
    }
}

export const githubInstallStates = new GithubInstallStates();
