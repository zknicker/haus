import type {
    RunnerAntigravityLoginCodeFrame,
    RunnerAntigravityLoginFinishedFrame,
    RunnerAntigravityLoginsFrame,
    RunnerAntigravityLoginStartFrame,
    RunnerSignInCancelFrame,
} from '@haus/api';
import type { RunnerLink } from '../run-context.ts';
import { antigravityBinary } from './antigravity-binary.ts';
import { createLoginFolder, deleteLogin, listLogins } from './antigravity-login-folder.ts';
import {
    type AntigravityLoginTimes,
    antigravityLoginTimes,
    startAntigravityLogin,
} from './antigravity-login-process.ts';

const cancelled = 'Sign-in cancelled.';

export interface AntigravityLoginOptions {
    readonly command?: () => readonly string[];
    readonly times?: AntigravityLoginTimes;
}

export type AntigravityLogins = ReturnType<typeof createAntigravityLogins>;

export function createAntigravityLogins(input: {
    dataDir: string;
    leaveLogin: (loginId: string) => Promise<void>;
    link: RunnerLink;
    log: (line: string) => void;
    options?: AntigravityLoginOptions;
}) {
    const command = input.options?.command ?? (() => [antigravityBinary()]);
    const times = input.options?.times ?? antigravityLoginTimes;
    const running = new Map<string, Running>();
    const unnamed = new Set<string>();

    const discarding = new Map<string, Promise<void>>();

    const discard = (loginId: string) => {
        const left = input.leaveLogin(loginId);
        const discarded =
            discarding.get(loginId) ??
            left
                .then(() => deleteLogin(input.dataDir, loginId))
                .catch((error: unknown) =>
                    input.log(
                        `Runner could not delete the Google login ${loginId}: ${error instanceof Error ? error.message : String(error)}`
                    )
                )
                .finally(() => discarding.delete(loginId));
        discarding.set(loginId, discarded);
        return discarded;
    };

    const signIn = async (signInId: string, run: Running) => {
        const folder = await createLoginFolder(input.dataDir, signInId);
        if (run.cancelled) {
            throw new Error(cancelled);
        }
        run.login = startAntigravityLogin({
            command: command(),
            folder,
            onLink: (link) =>
                input.link.send({ link, signInId, type: 'runner-antigravity-login-link' }),
            times,
        });
        await run.login.finished;
        if (run.cancelled) {
            throw new Error(cancelled);
        }
    };

    const finish = (signInId: string, result: RunnerAntigravityLoginFinishedFrame['result']) => {
        running.delete(signInId);
        input.link.send({ result, signInId, type: 'runner-antigravity-login-finished' });
    };

    const cancelRun = (run: Running) => {
        run.cancelled = true;
        run.login?.stop(cancelled);
    };

    const cancelAll = async () => {
        const runs = [...running.values()];
        for (const run of runs) {
            cancelRun(run);
        }
        await Promise.all(runs.map((run) => run.settled));
    };

    return {
        async cancel({ signInId }: RunnerSignInCancelFrame) {
            const run = running.get(signInId);
            if (run) {
                cancelRun(run);
                await run.settled;
            } else if (unnamed.delete(signInId)) {
                await discard(signInId);
            }
        },
        close: cancelAll,
        async keepOnly({ loginIds }: RunnerAntigravityLoginsFrame) {
            const named = new Set(loginIds);
            for (const loginId of named) {
                unnamed.delete(loginId);
            }
            const left = (await listLogins(input.dataDir)).filter(
                (loginId) => !(named.has(loginId) || running.has(loginId) || unnamed.has(loginId))
            );
            await Promise.all(left.map(discard));
        },
        async reattached() {
            unnamed.clear();
            await cancelAll();
        },
        start({ signInId }: RunnerAntigravityLoginStartFrame) {
            if (running.has(signInId)) {
                return;
            }
            const run: Running = { cancelled: false, login: null, settled: Promise.resolve() };
            running.set(signInId, run);
            run.settled = signIn(signInId, run).then(
                () => {
                    unnamed.add(signInId);
                    finish(signInId, { status: 'connected' });
                },
                async (error: unknown) => {
                    await discard(signInId);
                    finish(
                        signInId,
                        run.cancelled
                            ? { detail: cancelled, status: 'cancelled' }
                            : { detail: failureDetail(error), status: 'failed' }
                    );
                }
            );
        },
        submit({ code, signInId }: RunnerAntigravityLoginCodeFrame) {
            running.get(signInId)?.login?.submit(code);
        },
    };
}

interface Running {
    cancelled: boolean;
    login: ReturnType<typeof startAntigravityLogin> | null;
    settled: Promise<void>;
}

function failureDetail(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return text.trim().slice(0, 500).trim() || 'Sign-in failed.';
}
