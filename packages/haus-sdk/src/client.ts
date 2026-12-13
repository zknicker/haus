import type { HausChatEvent, HausChatMessage, HausEventList } from '@haus/api';
import { HausChatClient } from './chat-client.ts';
import type { HausRequestOptions } from './request.ts';

export type { HausRequestOptions } from './request.ts';

type HeaderFactory = HeadersInit | (() => HeadersInit | Promise<HeadersInit>);

export interface HausClientOptions {
    baseUrl: string;
    fetch?: typeof fetch;
    headers?: HeaderFactory;
    token?: string;
    WebSocket?: typeof WebSocket;
}

export interface HausEventSocketOptions {
    onEvent?: (event: HausChatEvent) => void;
    onMessage?: (event: MessageEvent<string>) => void;
    recipientId?: string | null;
}

export class HausApiError extends Error {
    readonly payload: unknown;
    readonly status: number;

    constructor(status: number, payload: unknown) {
        super(`Haus API request failed with status ${status}.`);
        this.name = 'HausApiError';
        this.payload = payload;
        this.status = status;
    }
}

export class HausClient {
    readonly chat: HausChatClient;
    readonly message: HausMessageClient;
    readonly realtime: HausRealtimeClient;

    readonly #baseUrl: string;
    readonly #fetch: typeof fetch;
    readonly #headers?: HeaderFactory;
    readonly #token?: string;
    readonly #WebSocket?: typeof WebSocket;

    constructor(options: HausClientOptions) {
        this.#baseUrl = options.baseUrl.replace(/\/+$/u, '');
        this.#fetch = options.fetch ?? fetch;
        this.#headers = options.headers;
        this.#token = options.token;
        this.#WebSocket = options.WebSocket ?? globalThis.WebSocket;
        this.chat = new HausChatClient(this);
        this.message = new HausMessageClient(this);
        this.realtime = new HausRealtimeClient(this);
    }

    async request<ResponseBody>(path: string, options: HausRequestOptions = {}) {
        const response = await this.#fetch(this.url(path, options.query), {
            body: options.body === undefined ? undefined : JSON.stringify(options.body),
            headers: await this.headers(options.headers, options.body !== undefined),
            method: options.method ?? 'GET',
        });

        if (!response.ok) {
            throw new HausApiError(response.status, await readResponse(response));
        }

        return (await response.json()) as ResponseBody;
    }

    socket(path: string, query?: HausRequestOptions['query']) {
        if (!this.#WebSocket) {
            throw new Error('No WebSocket implementation is available.');
        }

        return new this.#WebSocket(this.websocketUrl(path, query));
    }

    private url(path: string, query?: HausRequestOptions['query']) {
        const url = new URL(path, `${this.#baseUrl}/`);
        appendQuery(url, query);
        return url;
    }

    private websocketUrl(path: string, query?: HausRequestOptions['query']) {
        const url = this.url(path, query);
        url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
        return url;
    }

    private async headers(headers: HeadersInit | undefined, hasBody: boolean) {
        const output = new Headers(await resolveHeaders(this.#headers));

        if (hasBody && !output.has('content-type')) {
            output.set('content-type', 'application/json');
        }

        if (this.#token && !output.has('authorization')) {
            output.set('authorization', `Bearer ${this.#token}`);
        }

        for (const [key, value] of new Headers(headers)) {
            output.set(key, value);
        }

        return output;
    }
}

class HausRealtimeClient {
    readonly #client: HausClient;

    constructor(client: HausClient) {
        this.#client = client;
    }

    events(input: { limit?: number; recipientId?: string | null } = {}) {
        return this.#client.request<HausEventList>('/api/events', {
            query: {
                limit: input.limit,
                recipient_id: input.recipientId,
            },
        });
    }

    connect(input: HausEventSocketOptions = {}) {
        const socket = this.#client.socket('/api/events/ws', {
            recipient_id: input.recipientId,
        });

        if (input.onMessage) {
            socket.addEventListener('message', input.onMessage as EventListener);
        }

        if (input.onEvent) {
            socket.addEventListener('message', (event: MessageEvent<string>) => {
                input.onEvent?.(JSON.parse(event.data) as HausChatEvent);
            });
        }

        return socket;
    }
}

class HausMessageClient {
    readonly #client: HausClient;

    constructor(client: HausClient) {
        this.#client = client;
    }

    get(messageId: string) {
        return this.#client.request<HausChatMessage>(
            `/api/messages/${encodeURIComponent(messageId)}`
        );
    }
}

export function createHausClient(options: HausClientOptions) {
    return new HausClient(options);
}

function appendQuery(url: URL, query: HausRequestOptions['query']) {
    for (const [key, value] of Object.entries(query ?? {})) {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value));
        }
    }
}

async function resolveHeaders(headers: HeaderFactory | undefined) {
    if (typeof headers === 'function') {
        return await headers();
    }

    return headers;
}

async function readResponse(response: Response) {
    const text = await response.text();

    if (!text) {
        return null;
    }

    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}
