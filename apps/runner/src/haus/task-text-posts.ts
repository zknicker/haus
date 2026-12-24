import type { AgentSendInput } from '@haus/api';
import * as z from 'zod';
import type { CommittedSend, RunAuthority } from '../run-context.ts';
import { committedSendIn, requestedWordsIn } from './visible-messages.ts';

const sendPath = '/api/agent/messages/send';
const retryDelaysMs = [500, 1000, 2000, 5000];

export class TaskTextNotPostedError extends Error {
    constructor(reason: string) {
        super(`Haus could not post what this Task wrote. ${reason}`);
        this.name = 'TaskTextNotPostedError';
    }
}

export type TaskTextPosts = ReturnType<typeof createTaskTextPosts>;

export function createTaskTextPosts(input: {
    authority: RunAuthority;
    delaysMs?: readonly number[];
}) {
    const { authority, delaysMs = retryDelaysMs } = input;
    const commanded = new Set<string>();
    const written = new Set<string>();
    const sends: CommittedSend[] = [];
    return {
        commanded(requestBody: string, sentContent: string | undefined) {
            const asked = requestedWordsIn(requestBody);
            const words = asked?.content ?? sentContent;
            if (asked && words) {
                commanded.add(wordsKey(asked.target, words));
            }
        },
        async post(textId: string, message: { target: string; text: string }, signal: AbortSignal) {
            const key = wordsKey(message.target, message.text);
            if (commanded.has(key)) {
                return;
            }
            written.add(key);
            const request: Partial<AgentSendInput> = {
                content: message.text,
                nonce: `${authority.runId}:${textId}`,
                spoken: true,
                target: message.target,
            };
            const body = JSON.stringify(request);
            for (const delayMs of [...delaysMs, null]) {
                const outcome = await send(authority, body, signal);
                if (signal.aborted) {
                    return;
                }
                if (outcome.kind === 'posted') {
                    sends.push({ ...outcome.send, atMs: performance.now() });
                    return;
                }
                if (outcome.kind === 'refused' || delayMs === null) {
                    throw new TaskTextNotPostedError(outcome.reason);
                }
                await pause(delayMs, signal);
            }
        },
        repeats(pathname: string, requestBody: string) {
            const asked = pathname === sendPath ? requestedWordsIn(requestBody) : null;
            return Boolean(asked?.content && written.has(wordsKey(asked.target, asked.content)));
        },
        sends: () => [...sends],
    };
}

const refusalSchema = z.object({ message: z.string() });

async function send(authority: RunAuthority, body: string, signal: AbortSignal) {
    try {
        const response = await fetch(new URL(sendPath, authority.serverUrl), {
            body,
            headers: {
                authorization: `Bearer ${authority.runCredential}`,
                'content-type': 'application/json',
            },
            method: 'POST',
            signal,
        });
        const answer: unknown = await response.json().catch(() => null);
        const committed = response.ok ? committedSendIn(sendPath, body, answer) : null;
        if (committed) {
            return { kind: 'posted' as const, send: committed.send };
        }
        const reason =
            refusalSchema.safeParse(answer).data?.message ??
            `The Server answered HTTP ${response.status}.`;
        return {
            kind: response.status >= 500 ? ('unavailable' as const) : ('refused' as const),
            reason,
        };
    } catch (error) {
        return { kind: 'unavailable' as const, reason: String(error) };
    }
}

function wordsKey(target: string, text: string) {
    return `${target.trim()}\n${text.trim()}`;
}

function pause(ms: number, signal: AbortSignal) {
    return new Promise<void>((resolve) => {
        const done = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', done);
            resolve();
        };
        const timer = setTimeout(done, ms);
        signal.addEventListener('abort', done, { once: true });
    });
}
