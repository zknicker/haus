import type { ModelOAuthCredential } from '@haus/api';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { RunnerLink } from '../run-context.ts';
import { chatGptAuthUrl, refreshChatGptCredential } from './chatgpt-oauth.ts';

const shortestValidityMs = 5 * 60_000;
const refreshLimitMs = 15_000;

export function chatGptTokens(input: {
    authUrl?: string;
    book: ConnectionBook;
    connectionId: string;
    link: RunnerLink;
}) {
    const { authUrl = chatGptAuthUrl, book, connectionId, link } = input;
    const held = () => {
        const credential = book.get(connectionId)?.credential;
        if (credential?.kind !== 'oauth') {
            throw new Error('The ChatGPT sign-in is gone. Sign in again in Settings → Models.');
        }
        return credential.credential;
    };
    const isStale = ({ access, expires }: ModelOAuthCredential) =>
        access === book.refusedAccess(connectionId) || Date.now() + shortestValidityMs >= expires;
    const refresh = async () => {
        const from = held();
        if (isStale(from)) {
            const credential = await refreshChatGptCredential({
                authUrl,
                refresh: from.refresh,
                signal: AbortSignal.timeout(refreshLimitMs),
            }).catch(refuse);
            book.rotated(connectionId, { credential, from }, link);
        }
    };
    return {
        async fresh() {
            if (isStale(held())) {
                await book.serialize(connectionId, refresh);
            }
            return held();
        },
        held,
    };
}

function refuse(cause: unknown) {
    const text = cause instanceof Error ? cause.message : String(cause);
    const refused: Promise<never> = Promise.reject(
        new Error(`OAuth refresh failed for openai-codex: ${text}`, { cause })
    );
    return refused;
}
