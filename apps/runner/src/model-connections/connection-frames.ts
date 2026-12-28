import type { RunnerDownFrame } from '@haus/api';
import {
    type AntigravityLoginOptions,
    createAntigravityLogins,
} from '../antigravity/antigravity-login.ts';
import { chatGptAuthUrl } from '../codex/chatgpt-oauth.ts';
import { createChatGptSignIns } from '../codex/chatgpt-sign-ins.ts';
import { type InvocationClock, systemInvocationClock } from '../invocations/invocation-clock.ts';
import type { RunnerLink } from '../run-context.ts';
import type { ConnectionBook } from './connection-book.ts';

export interface ConnectionFrameOptions {
    readonly antigravityLogin?: AntigravityLoginOptions;
    readonly chatGptSignIn?: { readonly authUrl: string; readonly clock: InvocationClock };
}

export type ConnectionFrame = Extract<
    RunnerDownFrame,
    {
        type:
            | 'runner-antigravity-login-code'
            | 'runner-antigravity-login-start'
            | 'runner-antigravity-logins'
            | 'runner-connection-credential-ack'
            | 'runner-model-connections'
            | 'runner-sign-in-cancel'
            | 'runner-sign-in-start';
    }
>;

export function createConnectionFrames(input: {
    book: ConnectionBook;
    dataDir: string;
    link: RunnerLink;
    log: (line: string) => void;
    options: ConnectionFrameOptions;
}) {
    const { book, link, options } = input;
    const signIns = createChatGptSignIns({
        link,
        ...(options.chatGptSignIn ?? { authUrl: chatGptAuthUrl, clock: systemInvocationClock }),
    });
    const logins = createAntigravityLogins({
        dataDir: input.dataDir,
        leaveLogin: (loginId) => book.loginUse.leave(loginId),
        link,
        log: input.log,
        ...(options.antigravityLogin ? { options: options.antigravityLogin } : {}),
    });
    let listed: Promise<unknown> = Promise.resolve();
    const report = (error: unknown) =>
        input.log(`Runner could not clean up Google logins: ${String(error)}`);
    return {
        attached() {
            void book.resend(link);
            void logins.reattached();
        },
        close: logins.close,
        handle(frame: ConnectionFrame) {
            switch (frame.type) {
                case 'runner-model-connections':
                    listed = book.replace(frame.connections);
                    return;
                case 'runner-connection-credential-ack':
                    return void book.acknowledge(frame, link);
                case 'runner-sign-in-start':
                    return signIns.start(frame);
                case 'runner-sign-in-cancel':
                    signIns.cancel(frame);
                    return void logins.cancel(frame);
                case 'runner-antigravity-login-start':
                    return logins.start(frame);
                case 'runner-antigravity-login-code':
                    return logins.submit(frame);
                case 'runner-antigravity-logins':
                    return void listed.then(() => logins.keepOnly(frame)).catch(report);
                default:
                    return frame satisfies never;
            }
        },
    };
}
