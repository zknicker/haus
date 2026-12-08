import { hostedConnectorUrl } from './catalog.ts';
import type { HostedMcpAccess } from './supervisor.ts';

export function hostedMcpFetch(hosted: HostedMcpAccess | undefined, id: string): typeof fetch {
    const connectorUrl = hostedConnectorUrl(id);
    return Object.assign(
        async (input: string | URL | Request, init?: RequestInit) => {
            const url = new URL(input instanceof Request ? input.url : input);
            if (!(hosted && connectorUrl) || url.href !== connectorUrl) {
                throw new Error('Hosted MCP transport is unavailable.');
            }
            if (input instanceof Request) {
                throw new Error('Hosted MCP transport requires explicit request options.');
            }
            return await hosted.request(id, '/mcp', init);
        },
        { preconnect: fetch.preconnect }
    );
}
