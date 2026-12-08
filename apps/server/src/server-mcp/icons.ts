import { type McpIcon, mcpIconSchema } from '@haus/api';
import type { EffectRuntime } from '@haus/effect';
import * as z from 'zod';
import { env } from '../config/env.ts';
import { cacheAnonymousMcpIcons } from './icon-cache.ts';
import { encodeFetchedIcon, iconMediaTypes, readDataUrl } from './icon-encoding.ts';
import { iconRequestInit } from './icon-fetch.ts';
import { loadRemoteIcon, type McpIconFetch } from './icon-loader.ts';
import {
    decodePage,
    iconPageMaxBytes,
    iconPageMaxCandidates,
    parsePageIconLinks,
    siteHomeUrl,
} from './icon-page-links.ts';
import { safeFetch } from './safe-remote-fetch.ts';

export { iconRequestInit } from './icon-fetch.ts';
export type { McpIconFetch } from './icon-loader.ts';

const upstreamIconSchema = z
    .object({
        mimeType: z.string().optional(),
        sizes: z.array(z.string()).optional(),
        src: z.string(),
        theme: z.enum(['dark', 'light']).optional(),
    })
    .loose();

type UpstreamIcon = z.infer<typeof upstreamIconSchema>;

type RankableIcon = Pick<UpstreamIcon, 'mimeType' | 'sizes'>;

const upstreamIconsSchema = z.array(upstreamIconSchema).max(24);

const preferredMinimumPixels = 64;

const serviceHostLabels = new Set(['api', 'connect', 'mcp', 'remote', 'server']);

export interface McpIconResolverInput {
    connectionUrl: string;
    fetchImpl?: McpIconFetch;
    preferPageIcon?: boolean;
    serverInfoIcons: unknown;
    timeoutMs: number;
}

export type McpIconResolver = (input: McpIconResolverInput) => Promise<McpIcon | null>;

export function makeMcpIconResolver(runtime: EffectRuntime<never>): McpIconResolver {
    return cacheAnonymousMcpIcons((input) => resolveMcpIcon(runtime, input));
}

async function resolveMcpIcon(
    runtime: EffectRuntime<never>,
    input: McpIconResolverInput
): Promise<McpIcon | null> {
    const fetchImpl = input.fetchImpl ?? defaultIconFetch;
    const advertised = await resolveAdvertisedIcon(runtime, { ...input, fetchImpl });
    if (advertised) {
        return advertised;
    }
    const faviconUrl = siteFaviconUrl(input.connectionUrl);
    const pageInput = { faviconUrl, fetchImpl, timeoutMs: input.timeoutMs };
    if (input.preferPageIcon) {
        const pageIcon = await resolvePageIcon(runtime, pageInput);
        if (pageIcon) {
            return asIcon({ dark: pageIcon, light: pageIcon });
        }
    }
    const favicon =
        (await loadRemoteIcon(runtime, {
            encode: encodeFetchedIcon,
            fetchImpl,
            timeoutMs: input.timeoutMs,
            url: faviconUrl,
        })) ?? (input.preferPageIcon ? null : await resolvePageIcon(runtime, pageInput));
    return favicon ? asIcon({ dark: favicon, light: favicon }) : null;
}

async function resolvePageIcon(
    runtime: EffectRuntime<never>,
    input: { faviconUrl: null | string; fetchImpl: McpIconFetch; timeoutMs: number }
): Promise<string | null> {
    const pageUrl = siteHomeUrl(input.faviconUrl);
    if (!pageUrl) {
        return null;
    }
    const page = await loadRemoteIcon(runtime, {
        encode: (bytes, mediaType, url) => {
            const html = decodePage(bytes, mediaType);
            return html ? { html, url } : null;
        },
        fetchImpl: input.fetchImpl,
        limit: { maxBytes: iconPageMaxBytes, overflow: 'truncate' },
        timeoutMs: input.timeoutMs,
        url: pageUrl,
    });
    if (!page) {
        return null;
    }
    const candidates = rankIcons(parsePageIconLinks(page.html, page.url))
        .filter((link) => link.src !== input.faviconUrl)
        .slice(0, iconPageMaxCandidates);
    for (const candidate of candidates) {
        const loaded = await loadRemoteIcon(runtime, {
            encode: encodeFetchedIcon,
            fetchImpl: input.fetchImpl,
            timeoutMs: input.timeoutMs,
            url: candidate.src,
        });
        if (loaded) {
            return loaded;
        }
    }
    return null;
}

async function resolveAdvertisedIcon(
    runtime: EffectRuntime<never>,
    input: {
        connectionUrl: string;
        fetchImpl: McpIconFetch;
        serverInfoIcons: unknown;
        timeoutMs: number;
    }
): Promise<McpIcon | null> {
    const parsed = upstreamIconsSchema.safeParse(input.serverInfoIcons);
    if (!parsed.success || parsed.data.length === 0) {
        return null;
    }
    const loads = new Map<string, Promise<string | null>>();
    const context = { ...input, loads };
    const [light, dark] = await Promise.all([
        loadVariant(runtime, parsed.data, 'light', context),
        loadVariant(runtime, parsed.data, 'dark', context),
    ]);
    return asIcon({ dark: dark ?? light, light: light ?? dark });
}

async function loadVariant(
    runtime: EffectRuntime<never>,
    icons: UpstreamIcon[],
    theme: 'dark' | 'light',
    input: {
        connectionUrl: string;
        fetchImpl: McpIconFetch;
        loads: Map<string, Promise<string | null>>;
        timeoutMs: number;
    }
): Promise<string | null> {
    const candidates = rankIcons(icons.filter((icon) => (icon.theme ?? theme) === theme));
    for (const candidate of candidates) {
        const pending =
            input.loads.get(candidate.src) ??
            (candidate.src.startsWith('data:')
                ? Promise.resolve(readDataUrl(candidate.src))
                : loadRemoteIcon(runtime, {
                      encode: encodeFetchedIcon,
                      fetchImpl: input.fetchImpl,
                      timeoutMs: input.timeoutMs,
                      url: sameOriginIconUrl(candidate.src, input.connectionUrl),
                  }));
        input.loads.set(candidate.src, pending);
        const loaded = await pending;
        if (loaded) {
            return loaded;
        }
    }
    return null;
}

function rankIcons<Icon extends RankableIcon>(icons: Icon[]): Icon[] {
    return icons
        .filter((icon) => !icon.mimeType || iconMediaTypes.has(icon.mimeType.toLowerCase()))
        .sort((left, right) => iconRank(left) - iconRank(right));
}

function iconRank(icon: RankableIcon): number {
    const pixels = largestDeclaredPixels(icon);
    if (pixels === 'any') {
        return 0;
    }
    if (pixels === null) {
        return 2;
    }
    return pixels >= preferredMinimumPixels ? 1 + pixels / 100_000 : 3 - pixels / 100_000;
}

function largestDeclaredPixels(icon: RankableIcon): 'any' | null | number {
    if (!icon.sizes || icon.sizes.length === 0) {
        return null;
    }
    if (icon.sizes.some((size) => size.trim().toLowerCase() === 'any')) {
        return 'any';
    }
    const widths = icon.sizes
        .map((size) => Number.parseInt(size.trim().toLowerCase().split('x')[0] ?? '', 10))
        .filter((width) => Number.isFinite(width) && width > 0);
    return widths.length > 0 ? Math.max(...widths) : null;
}

function sameOriginIconUrl(src: string, connectionUrl: string): null | string {
    try {
        const icon = new URL(src);
        const connection = new URL(connectionUrl);
        if (icon.protocol !== 'https:' || icon.origin !== connection.origin) {
            return null;
        }
        return icon.toString();
    } catch {
        return null;
    }
}

export function siteFaviconUrl(connectionUrl: string): null | string {
    try {
        const { hostname, protocol } = new URL(connectionUrl);
        if (protocol !== 'https:') {
            return null;
        }
        const labels = hostname.split('.');
        const site =
            labels.length > 2 && serviceHostLabels.has(labels[0])
                ? labels.slice(1).join('.')
                : hostname;
        return `https://${site}/favicon.ico`;
    } catch {
        return null;
    }
}

function asIcon(candidate: { dark: null | string; light: null | string }): McpIcon | null {
    const deduped =
        candidate.dark === candidate.light ? { dark: null, light: candidate.light } : candidate;
    const parsed = mcpIconSchema.safeParse(deduped);
    return parsed.success ? parsed.data : null;
}

async function defaultIconFetch(url: string, signal: AbortSignal): Promise<Response> {
    return await safeFetch(url, { ...iconRequestInit, signal }, 'MCP connection icon request', {
        allowPrivateNetworks: env.HAUS_MCP_ALLOW_PRIVATE_NETWORKS,
    });
}
