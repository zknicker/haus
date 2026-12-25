import * as z from 'zod';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { PiConnectionModels } from '../pi/pi-models.ts';

const chatGptSchema = z.object({ access: z.string().min(1), accountId: z.string().min(1) });

export type CodexSignIn = ReturnType<typeof codexSignIn>;

export function codexSignIn(input: {
    book: ConnectionBook;
    connectionId: string;
    refresher: PiConnectionModels;
}) {
    const { book, connectionId, refresher } = input;
    let handedOut: string | null = null;
    const credential = () => book.get(connectionId)?.credential;
    const readChatGpt = () => {
        const held = credential();
        if (held?.kind !== 'oauth') {
            throw new Error('The ChatGPT sign-in is gone. Sign in again in Settings → Models.');
        }
        return chatGptSchema.parse(held.credential);
    };
    const chatGptTokens = async () => {
        await refresher.models.getAuth(refresher.providerId);
        const { access, accountId } = readChatGpt();
        handedOut = access;
        return { accessToken: access, chatgptAccountId: accountId, chatgptPlanType: null };
    };
    return {
        async login() {
            const held = credential();
            return held?.kind === 'api-key'
                ? { apiKey: held.key, type: 'apiKey' as const }
                : { ...(await chatGptTokens()), type: 'chatgptAuthTokens' as const };
        },
        async renew() {
            const { access } = readChatGpt();
            if (access === handedOut) {
                book.refuseAccess(connectionId, access);
            }
            return await chatGptTokens();
        },
    };
}
