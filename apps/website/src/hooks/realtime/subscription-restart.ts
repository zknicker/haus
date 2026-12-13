import { classifyStreamError } from './realtime-refusal.ts';

export interface SubscriptionRestart {
    completed: (restart: () => void) => void;
    dispose: () => void;
    failed: (error: unknown, restart: () => void) => void;
    started: () => void;
}

export interface SubscriptionRestartOptions {
    cancel: (handle: ReturnType<typeof setTimeout>) => void;
    onChatMissing: () => void;
    onMembershipLost: () => void;
    refreshSession: () => Promise<boolean>;
    report: (message: string, error: unknown) => void;
    schedule: (run: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
    stream: string;
}

export const subscriptionRestartInitialDelayMs = 1000;
export const subscriptionRestartMaxDelayMs = 30_000;

export const createSubscriptionRestart: (
    options: SubscriptionRestartOptions
) => SubscriptionRestart = (options) => {
    const { cancel, report, schedule, stream } = options;
    let attempt = 0;
    let disposed = 0;
    let pending: ReturnType<typeof setTimeout> | null = null;

    const dispose = () => {
        disposed += 1;
        if (pending !== null) {
            cancel(pending);
            pending = null;
        }
    };
    const scheduleRestart = (restart: () => void) => {
        const delayMs = subscriptionRestartDelayMs(attempt);
        attempt += 1;
        pending = schedule(() => {
            pending = null;
            restart();
        }, delayMs);
        return delayMs;
    };

    return {
        completed(restart) {
            dispose();
            const delayMs = scheduleRestart(restart);
            report(`[haus] ${stream} completed; restarting in ${delayMs} ms`, null);
        },
        dispose,
        failed(error, restart) {
            dispose();
            const end = classifyStreamError(error);
            if (end === 'membership_lost') {
                report(`[haus] ${stream} lost Server membership; not restarting`, error);
                options.onMembershipLost();
                return;
            }
            if (end === 'chat_missing') {
                report(`[haus] ${stream} names a Chat the Server no longer has; stopping`, error);
                options.onChatMissing();
                return;
            }
            if (end === 'role_required') {
                report(`[haus] ${stream} needs a role the viewer lacks; stopping`, error);
                return;
            }
            if (end === 'unauthorized') {
                report(`[haus] ${stream} was unauthorized; refreshing the session`, error);
                const generation = disposed;
                void options.refreshSession().then(
                    (signedIn) => {
                        if (signedIn && generation === disposed) {
                            scheduleRestart(restart);
                        }
                    },
                    () => {
                        if (generation === disposed) {
                            scheduleRestart(restart);
                        }
                    }
                );
                return;
            }
            const delayMs = scheduleRestart(restart);
            report(`[haus] ${stream} failed; restarting in ${delayMs} ms`, error);
        },
        started() {
            dispose();
            attempt = 0;
        },
    } satisfies SubscriptionRestart;
};

export function subscriptionRestartDelayMs(attempt: number) {
    return Math.min(
        subscriptionRestartInitialDelayMs * 2 ** attempt,
        subscriptionRestartMaxDelayMs
    );
}
