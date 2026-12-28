import { modelOAuthCredentialSchema } from '@haus/api';
import * as z from 'zod';

export const chatGptAuthUrl = 'https://auth.openai.com';
export const chatGptClientId = 'app_EMoamEEZ73f0CkXaXp7hrann';

const deviceRedirectUri = `${chatGptAuthUrl}/deviceauth/callback`;

const tokensSchema = z.object({
    access_token: z.string().min(1),
    expires_in: z.number(),
    refresh_token: z.string().min(1),
});
const accountClaims = z.object({
    'https://api.openai.com/auth': z.object({ chatgpt_account_id: z.string().min(1) }),
});
const errorCode = z.string().regex(/^[a-z][a-z_]{0,63}$/u);
const refusalSchema = z.object({
    error: z.union([errorCode, z.object({ code: errorCode }).transform(({ code }) => code)]),
});

export async function exchangeChatGptCode(input: {
    authUrl: string;
    code: string;
    signal: AbortSignal;
    verifier: string;
}) {
    const response = await askForTokens(input, {
        code: input.code,
        code_verifier: input.verifier,
        grant_type: 'authorization_code',
        redirect_uri: deviceRedirectUri,
    });
    return await credentialFrom(response, 'exchange');
}

export async function refreshChatGptCredential(input: {
    authUrl: string;
    refresh: string;
    signal: AbortSignal;
}) {
    const response = await askForTokens(input, {
        grant_type: 'refresh_token',
        refresh_token: input.refresh,
    });
    return await credentialFrom(response, 'refresh');
}

export async function refusalOf(response: Response) {
    const refusal = refusalSchema.safeParse(parsedJson(await response.text()));
    return refusal.success ? refusal.data.error : null;
}

export function parsedJson(text: string) {
    try {
        const parsed: unknown = JSON.parse(text);
        return parsed;
    } catch {
        return null;
    }
}

function askForTokens(
    { authUrl, signal }: { authUrl: string; signal: AbortSignal },
    grant: Record<string, string>
) {
    return fetch(`${authUrl}/oauth/token`, {
        body: new URLSearchParams({ ...grant, client_id: chatGptClientId }),
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        method: 'POST',
        signal,
    });
}

async function credentialFrom(response: Response, operation: 'exchange' | 'refresh') {
    if (!response.ok) {
        const refusal = await refusalOf(response);
        throw new Error(
            `OpenAI Codex token ${operation} failed (${response.status})${refusal ? `: ${refusal}` : ''}`
        );
    }
    const tokens = tokensSchema.safeParse(parsedJson(await response.text()));
    if (!tokens.success) {
        throw new Error(`OpenAI Codex token ${operation} response missing fields`);
    }
    const { access_token: access, expires_in: seconds, refresh_token: refresh } = tokens.data;
    return modelOAuthCredentialSchema.parse({
        access,
        accountId: accountIdIn(access),
        expires: Date.now() + seconds * 1000,
        refresh,
    });
}

function accountIdIn(access: string) {
    const payload = Buffer.from(access.split('.')[1] ?? '', 'base64url').toString('utf8');
    const claims = accountClaims.safeParse(parsedJson(payload));
    if (!claims.success) {
        throw new Error('Failed to extract accountId from token');
    }
    return claims.data['https://api.openai.com/auth'].chatgpt_account_id;
}
