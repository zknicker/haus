import type { RunnerModelConnection } from '@haus/api';

const searchTools = {
    openrouter: 'openrouter:web_search',
    xai: 'web_search',
} as const;

export type WebSearchRoute = 'hosted' | 'off';

export function hostedSearchTool(provider: string) {
    return Object.hasOwn(searchTools, provider)
        ? { type: searchTools[provider as keyof typeof searchTools] }
        : null;
}

export function webSearchRoute(
    connection: Pick<RunnerModelConnection, 'webSearch'>,
    provider: string
) {
    const route: WebSearchRoute =
        connection.webSearch && hostedSearchTool(provider) ? 'hosted' : 'off';
    return route;
}
