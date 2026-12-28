import * as z from 'zod';
import type { InvocationClock } from '../invocations/invocation-clock.ts';
import {
    chatGptAuthUrl,
    chatGptClientId,
    exchangeChatGptCode,
    parsedJson,
    refusalOf,
} from './chatgpt-oauth.ts';

const approvalLimitMs = 15 * 60_000;
const shortestIntervalMs = 1000;
const slowDownMs = 5000;

const deviceSchema = z.object({
    device_auth_id: z.string().min(1),
    interval: z
        .union([z.number(), z.string().trim().min(1).transform(Number)])
        .pipe(z.number().nonnegative()),
    user_code: z.string().min(1),
});
const approvalSchema = z.object({
    authorization_code: z.string().min(1),
    code_verifier: z.string().min(1),
});

type Device = z.infer<typeof deviceSchema>;

interface SignInRequest {
    readonly authUrl: string;
    readonly clock: InvocationClock;
    readonly signal: AbortSignal;
}

export async function signInWithDeviceCode(
    input: SignInRequest & {
        onCode(code: { userCode: string; verificationUri: string }): void;
    }
) {
    const device = await startDevice(input);
    input.onCode({
        userCode: device.user_code,
        verificationUri: `${chatGptAuthUrl}/codex/device`,
    });
    const approved = await approvalOf(device, input);
    return await exchangeChatGptCode({
        ...input,
        code: approved.authorization_code,
        verifier: approved.code_verifier,
    });
}

async function startDevice(input: SignInRequest) {
    const response = await post(input, 'usercode', { client_id: chatGptClientId });
    if (!response.ok) {
        throw new Error(await failureText('device code request', response));
    }
    const device = deviceSchema.safeParse(parsedJson(await response.text()));
    if (!device.success) {
        throw new Error('Invalid OpenAI Codex device code response');
    }
    return device.data;
}

async function approvalOf(device: Device, input: SignInRequest) {
    const expiry = new AbortController();
    const deadline = input.clock.schedule(
        () => expiry.abort(new Error('Device flow timed out')),
        approvalLimitMs
    );
    const ended = AbortSignal.any([input.signal, expiry.signal]);
    let intervalMs = Math.max(shortestIntervalMs, Math.floor(device.interval * 1000));
    try {
        for (;;) {
            const answer = await poll(device, input);
            if (typeof answer !== 'string') {
                return answer;
            }
            intervalMs += answer === 'slow-down' ? slowDownMs : 0;
            await waited(input.clock, intervalMs, ended);
        }
    } finally {
        deadline.cancel();
    }
}

async function poll(device: Device, input: SignInRequest) {
    const response = await post(input, 'token', {
        device_auth_id: device.device_auth_id,
        user_code: device.user_code,
    });
    if (response.ok) {
        const approval = approvalSchema.safeParse(parsedJson(await response.text()));
        if (!approval.success) {
            throw new Error('Invalid OpenAI Codex device auth token response');
        }
        return approval.data;
    }
    if (response.status === 403 || response.status === 404) {
        return 'pending' as const;
    }
    const refusal = await refusalOf(response);
    switch (refusal) {
        case 'deviceauth_authorization_pending':
            return 'pending' as const;
        case 'slow_down':
            return 'slow-down' as const;
        default:
            throw new Error(describeFailure('device auth', response.status, refusal));
    }
}

function post({ authUrl, signal }: SignInRequest, path: 'token' | 'usercode', body: object) {
    return fetch(`${authUrl}/api/accounts/deviceauth/${path}`, {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
        signal,
    });
}

async function failureText(step: string, response: Response) {
    return response.status === 404
        ? 'OpenAI Codex device code login is not enabled for this server.'
        : describeFailure(step, response.status, await refusalOf(response));
}

function describeFailure(step: string, status: number, refusal: string | null) {
    return `OpenAI Codex ${step} failed with status ${status}${refusal ? `: ${refusal}` : ''}`;
}

function waited(clock: InvocationClock, delayMs: number, ended: AbortSignal) {
    const { promise, reject, resolve } = Promise.withResolvers<void>();
    const stop = () => {
        timer.cancel();
        reject(ended.reason);
    };
    const timer = clock.schedule(() => {
        ended.removeEventListener('abort', stop);
        resolve();
    }, delayMs);
    if (ended.aborted) {
        stop();
    }
    ended.addEventListener('abort', stop, { once: true });
    return promise;
}
