export interface OriginHeaders {
    headers?: Record<string, string | string[] | undefined>;
    protocol?: string;
}

export function triggerUrl(origin: string, triggerId: string): string {
    return new URL(`/api/triggers/${triggerId}`, origin).toString();
}

export function triggerCurlCommand(url: string, secret: string): string {
    return `curl -X POST ${url} -H "Authorization: Bearer ${secret}" -H "Content-Type: application/json" -d '{"hello":"world"}'`;
}

export function publicOrigin(carrier: OriginHeaders): string {
    const headers = carrier.headers;
    const host = firstHeader(headers?.['x-forwarded-host']) ?? firstHeader(headers?.host);
    const protocol = firstHeader(headers?.['x-forwarded-proto']) ?? carrier.protocol ?? 'http';
    return `${protocol.split(',')[0].trim()}://${(host ?? '127.0.0.1').split(',')[0].trim()}`;
}

function firstHeader(value: string | string[] | undefined): string | undefined {
    const header = Array.isArray(value) ? value[0] : value;
    return typeof header === 'string' && header.length > 0 ? header : undefined;
}
