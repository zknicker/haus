import {
    type RunnerSignInCancelFrame,
    type RunnerSignInFinishedFrame,
    type RunnerSignInStartFrame,
    runnerSignInCodeFrameSchema,
} from '@haus/api';
import type { InvocationClock } from '../invocations/invocation-clock.ts';
import type { RunnerLink } from '../run-context.ts';
import { signInWithDeviceCode } from './chatgpt-device-code.ts';

const detailMax = 500;

export function createChatGptSignIns(input: {
    authUrl: string;
    clock: InvocationClock;
    link: RunnerLink;
}) {
    const { authUrl, clock, link } = input;
    const running = new Map<string, AbortController>();

    const showCode = (signInId: string, shown: { userCode: string; verificationUri: string }) => {
        const code = runnerSignInCodeFrameSchema.safeParse({
            ...shown,
            signInId,
            type: 'runner-sign-in-code',
        });
        if (!code.success) {
            throw new Error('The provider sent a sign-in code Haus cannot show.');
        }
        link.send(code.data);
    };

    const finish = (signInId: string, result: RunnerSignInFinishedFrame['result']) => {
        link.send({ result, signInId, type: 'runner-sign-in-finished' });
    };

    return {
        cancel(frame: RunnerSignInCancelFrame) {
            running.get(frame.signInId)?.abort();
        },
        start({ signInId }: RunnerSignInStartFrame) {
            if (running.has(signInId)) {
                return;
            }
            const controller = new AbortController();
            const { signal } = controller;
            running.set(signInId, controller);
            signInWithDeviceCode({
                authUrl,
                clock,
                onCode: (code) => showCode(signInId, code),
                signal,
            })
                .then(
                    (credential) => finish(signInId, { credential, status: 'connected' }),
                    (error: unknown) =>
                        finish(
                            signInId,
                            signal.aborted
                                ? { detail: 'Sign-in cancelled.', status: 'cancelled' }
                                : { detail: failureDetail(error), status: 'failed' }
                        )
                )
                .then(() => running.delete(signInId));
        },
    };
}

function failureDetail(error: unknown) {
    const text = error instanceof Error ? error.message : String(error);
    return text.trim().slice(0, detailMax).trim() || 'Sign-in failed.';
}
