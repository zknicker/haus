import { expect, test } from 'bun:test';
import { mcpIconMaxBytes, browserRequestSchema } from '@haus/api';
import { safeFetch } from '@haus/api/node/safe-remote-fetch';
import { readIcon } from './site-icon.ts';

const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
test('only bounded raster icons leave the Computer as inline images', async () => {
    const headers = { 'Content-Type': 'image/png' };
    const bytes = Buffer.from(png, 'base64');
    expect(await readIcon(new Response(bytes, { headers }))).toBe('data:image/png;base64,' + png);
    expect(await readIcon(new Response('<svg/>', { headers }))).toBeNull();
    expect(await readIcon(new Response(bytes, { headers, status: 404 }))).toBeNull();
    const large = Buffer.concat([bytes, Buffer.alloc(mcpIconMaxBytes)]);
    expect(await readIcon(new Response(large, { headers }))).toBeNull();
});
test('a site icon cannot request a URL, a private address or a redirect outside its rule', async () => {
    const request = {
        type: 'browser-request',
        requestId: 'req_browser000000000',
        operation: { kind: 'favicon', domain: 'shop.example/path' },
    };
    expect(browserRequestSchema.safeParse(request).success).toBe(false);
    const lookedUp: string[] = [];
    const options = {
        siteDomain: 'shop.example',
        allowPrivateNetworks: false,
        lookupHost: async (host: string) => {
            lookedUp.push(host);
            return ['127.0.0.1'];
        },
    };
    for (const url of [
        'https://other.example/favicon.ico',
        'https://notshop.example',
        'https://shop.example:8443',
        'http://shop.example',
    ]) {
        await expect(safeFetch(url, {}, 'icon', options)).rejects.toThrow('left the assigned site');
    }
    await expect(
        safeFetch('https://www.shop.example/favicon.ico', {}, 'icon', options)
    ).rejects.toThrow('private or local');
    expect(lookedUp).toEqual(['www.shop.example']);
});
