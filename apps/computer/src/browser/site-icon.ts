import { mcpIconMaxBytes } from '@haus/api';
import { encodeFetchedIcon, iconMediaTypes } from '@haus/api/node/icon-encoding';
import { safeFetch } from '@haus/api/node/safe-remote-fetch';
import { readBrowserConfig } from './settings.ts';

const cache = new Map<string, { expires: number; icon: Promise<string | null> }>();

export async function siteIcon(root: string, domain: string) {
    const config = await readBrowserConfig(root);
    if (!config.enabled || !config.connection) {
        return null;
    }
    const key = root + '\n' + domain;
    const saved = cache.get(key);
    if (saved && saved.expires > Date.now()) {
        return saved.icon;
    }
    const oldest = cache.keys().next().value;
    if (cache.size >= 128 && oldest) {
        cache.delete(oldest);
    }
    const icon = fetchIcon(domain);
    cache.set(key, { expires: Date.now() + 30 * 60_000, icon });
    return icon;
}

async function fetchIcon(domain: string) {
    try {
        const response = await safeFetch(
            'https://' + domain + '/favicon.ico',
            {
                signal: AbortSignal.timeout(4000),
                credentials: 'omit',
                headers: { accept: 'image/x-icon,image/png,image/webp,image/jpeg' },
            },
            'Site icon',
            { allowPrivateNetworks: false, siteDomain: domain }
        );
        return await readIcon(response);
    } catch {
        return null;
    }
}

export async function readIcon(response: Response) {
    const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (
        !response.ok ||
        !type ||
        !iconMediaTypes.has(type) ||
        Number(response.headers.get('content-length')) > mcpIconMaxBytes
    ) {
        await response.body?.cancel();
        return null;
    }
    if (!response.body) {
        return null;
    }
    const bytes = new Uint8Array(mcpIconMaxBytes);
    let count = 0;
    for await (const chunk of response.body) {
        if (count + chunk.length > bytes.length) {
            return null;
        }
        bytes.set(chunk, count);
        count += chunk.length;
    }
    return encodeFetchedIcon(bytes.subarray(0, count), type);
}
