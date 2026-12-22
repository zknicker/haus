import * as z from 'zod';

const githubApiBaseUrl = 'https://api.github.com';
const githubApiVersion = '2022-11-28';

export type GithubCredential =
    | { jwt: string; kind: 'app' }
    | { kind: 'anonymous' }
    | { kind: 'installation' | 'user'; token: string };

export interface GithubRequest {
    accept?: string;
    body?: Record<string, unknown>;
    credential: GithubCredential;
    method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
    path: string;
    query?: Record<string, number | string | undefined>;
    reviver?: GithubJsonReviver;
}

export type GithubJsonReviver = (
    key: string,
    value: unknown,
    context?: { source?: string }
) => unknown;

export interface GithubResponse {
    body: unknown;
    headers: Headers;
    status: number;
}

export type GithubApiFailure = 'not_found' | 'refused' | 'retryable';

export class GithubApiError extends Error {
    constructor(
        readonly failure: GithubApiFailure,
        readonly status: number | null,
        message: string,
        readonly detail: string | null = null
    ) {
        super(message);
        this.name = 'GithubApiError';
    }
}

export interface GithubApiTransport {
    baseUrl?: string;
    fetch?: typeof fetch;
}

export async function githubRequest(request: GithubRequest, transport: GithubApiTransport = {}) {
    const url = githubUrl(request, transport.baseUrl ?? githubApiBaseUrl);
    const authorization = authorizationOf(request.credential);
    const headers: Record<string, string> = {
        accept: request.accept ?? 'application/vnd.github+json',
        ...(authorization ? { authorization } : {}),
        ...(request.body ? { 'content-type': 'application/json' } : {}),
        'x-github-api-version': githubApiVersion,
    };
    let response: Response;
    try {
        response = await (transport.fetch ?? fetch)(url, {
            ...(request.body ? { body: JSON.stringify(request.body) } : {}),
            headers,
            method: request.method ?? 'GET',
        });
    } catch (cause) {
        throw new GithubApiError('retryable', null, `GitHub request failed: ${String(cause)}`);
    }
    if (!response.ok) {
        throw new GithubApiError(
            classifyGithubFailure(response),
            response.status,
            `GitHub answered ${response.status} for ${request.method ?? 'GET'} ${url.pathname}.`,
            await refusalDetail(response)
        );
    }
    const text = await response.text();
    return {
        body: text ? (JSON.parse(text, request.reviver) as unknown) : null,
        headers: response.headers,
        status: response.status,
    } satisfies GithubResponse;
}

export function githubNextPage(headers: Headers) {
    const link = headers.get('link');
    const next = link?.split(',').find((part) => /rel="next"/u.test(part));
    return next?.match(/<([^>]+)>/u)?.[1] ?? null;
}

export function classifyGithubFailure(response: Pick<Response, 'headers' | 'status'>) {
    const { status } = response;
    if (status === 404) {
        return 'not_found' satisfies GithubApiFailure;
    }
    if (status === 429 || status >= 500 || (status === 403 && isRateLimited(response.headers))) {
        return 'retryable' satisfies GithubApiFailure;
    }
    return 'refused' satisfies GithubApiFailure;
}

function authorizationOf(credential: GithubCredential) {
    switch (credential.kind) {
        case 'anonymous':
            return null;
        case 'app':
            return `Bearer ${credential.jwt}`;
        default:
            return `Bearer ${credential.token}`;
    }
}

const refusalSchema = z.object({ message: z.string().trim().min(1) });

async function refusalDetail(response: Response) {
    try {
        return refusalSchema.safeParse(await response.json()).data?.message ?? null;
    } catch {
        return null;
    }
}

function isRateLimited(headers: Headers) {
    return headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after');
}

function githubUrl(request: GithubRequest, baseUrl: string) {
    const url = /^https?:\/\//u.test(request.path)
        ? new URL(request.path)
        : new URL(`${baseUrl}${request.path}`);
    if (url.origin !== new URL(baseUrl).origin) {
        throw new Error(`Refusing a GitHub request outside ${baseUrl}: ${url.origin}`);
    }
    for (const [key, value] of Object.entries(request.query ?? {})) {
        if (value !== undefined) {
            url.searchParams.set(key, String(value));
        }
    }
    return url;
}
