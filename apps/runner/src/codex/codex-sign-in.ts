import * as z from 'zod';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { RunnerLink } from '../run-context.ts';
import { chatGptTokens } from './chatgpt-tokens.ts';

const chatGptSchema = z.object({ access: z.string().min(1), accountId: z.string().min(1) });

export type CodexSignIn = ReturnType<typeof codexSignIn>;

export function codexSignIn(input: {
    authUrl?: string;
    book: ConnectionBook;
    connectionId: string;
    link: RunnerLink;
}) {
    const { book, connectionId } = input;
    const tokens = chatGptTokens(input);
    let handedOut: string | null = null;
    const freshTokens = async () => {
        const { access, accountId } = chatGptSchema.parse(await tokens.fresh());
        handedOut = access;
        return { accessToken: access, chatgptAccountId: accountId, chatgptPlanType: null };
    };
    return {
        async login() {
            const held = book.get(connectionId)?.credential;
            return held?.kind === 'api-key'
                ? { apiKey: held.key, type: 'apiKey' as const }
                : { ...(await freshTokens()), type: 'chatgptAuthTokens' as const };
        },
        async renew() {
            const { access } = tokens.held();
            if (access === handedOut) {
                book.refuseAccess(connectionId, access);
            }
            return await freshTokens();
        },
    };
}
