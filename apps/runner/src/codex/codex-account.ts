import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { digest } from '../turn/pooled-harness.ts';
import type { RuntimeLaunch } from '../turn/runtime-driver.ts';

const madeWithSchema = z.object({
    account: z.string(),
    connectionId: z.string(),
    label: z.string(),
    threadId: z.string(),
});

export async function codexAccount(
    { agentDir, connection }: RuntimeLaunch,
    account: string,
    threadId: string
) {
    const path = join(agentDir, 'codex', 'haus-account.json');
    const now = {
        account: digest(account),
        connectionId: connection.id,
        label: connection.label,
        threadId,
    };
    const last = await readMadeWith(path);
    const madeWith = last?.threadId === threadId ? last : null;
    const keep = () => writeFile(path, JSON.stringify(now));
    if (!madeWith) {
        await keep();
    }
    return {
        keep,
        refusal: madeWith && madeWith.account !== now.account ? refusalOf(madeWith, now) : null,
    };
}

export type CodexAccount = Awaited<ReturnType<typeof codexAccount>>;

export function accountOf({ credential }: RuntimeLaunch['connection']) {
    switch (credential.kind) {
        case 'oauth':
            return credential.credential.accountId;
        case 'api-key':
            return credential.key;
        default:
            throw new Error('Codex needs a ChatGPT sign-in or an OpenAI API key.');
    }
}

function refusalOf(madeWith: z.infer<typeof madeWithSchema>, now: z.infer<typeof madeWithSchema>) {
    const [name, fix] =
        madeWith.connectionId === now.connectionId
            ? [
                  `the account ${madeWith.label} was signed in to before`,
                  'Sign in to that account again in Settings → Models',
              ]
            : [madeWith.label, 'Switch back to it'];
    return `This conversation was made with ${name}. ${fix}, or start a fresh session to go on without the conversation.`;
}

async function readMadeWith(path: string) {
    try {
        return madeWithSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    } catch {
        return null;
    }
}
