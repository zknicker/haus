import { type BrowserRequest, browserRequestSchema, browserResultSchema } from '@haus/api';
import { type EffectRuntime, tracePromise } from '@haus/effect';
import { getComputerBrowserSettings, saveComputerBrowserSettings } from './settings.ts';
import { siteIcon } from './site-icon.ts';

export function parseBrowserRequest(value: unknown) {
    const parsed = browserRequestSchema.safeParse(value);
    return (parsed.success ? parsed.data : null) satisfies BrowserRequest | null;
}

export function handleBrowserRequest(
    frame: unknown,
    input: {
        browserRoot: string;
        runtime: EffectRuntime<never>;
        send(frame: unknown): boolean;
        track<T>(work: Promise<T>): Promise<T>;
    }
) {
    const request = parseBrowserRequest(frame);
    if (!request) {
        return false;
    }
    void input.track(
        runBrowserRequest(input.browserRoot, request, input.runtime).then((result) =>
            input.send(result)
        )
    );
    return true;
}

export async function runBrowserRequest(
    root: string,
    request: BrowserRequest,
    runtime: EffectRuntime<never>
) {
    try {
        return await tracePromise(
            runtime,
            'haus.browser.operation',
            {
                'haus.operation': `browser.${request.operation.kind}`,
                'haus.request.id': request.requestId,
            },
            () => runBrowserOperation(root, request, runtime),
            request.traceContext
        );
    } catch (error) {
        return browserResultSchema.parse({
            error: safeBrowserError(error),
            requestId: request.requestId,
            type: 'browser-result',
        });
    }
}

async function runBrowserOperation(
    root: string,
    request: BrowserRequest,
    runtime: EffectRuntime<never>
) {
    const result =
        request.operation.kind === 'favicon'
            ? { kind: 'favicon' as const, value: await siteIcon(root, request.operation.domain) }
            : request.operation.kind === 'get'
              ? {
                    kind: 'settings' as const,
                    value: await getComputerBrowserSettings(root),
                }
              : {
                    kind: 'settings' as const,
                    value: await saveComputerBrowserSettings(
                        root,
                        request.operation.input,
                        runtime
                    ),
                };

    return browserResultSchema.parse({
        requestId: request.requestId,
        result,
        type: 'browser-result',
    });
}

function safeBrowserError(error: unknown) {
    const message = error instanceof Error ? error.message : 'The Browser request failed.';
    return message.slice(0, 500) || 'The Browser request failed.';
}
