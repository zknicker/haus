import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';

let browser: Browser;
let server: ReturnType<typeof Bun.serve>;

beforeAll(async () => {
    const result = await Bun.build({
        define: {
            'import.meta.env': JSON.stringify({ DEV: false, MODE: 'test', PROD: true }),
            'process.env.NODE_ENV': JSON.stringify('development'),
        },
        entrypoints: ['turn-actions-fixture'],
        target: 'browser',
        plugins: [
            {
                name: 'turn-actions-fixture',
                setup(build) {
                    build.onResolve({ filter: /^react\/jsx(?:-dev)?-runtime$/u }, ({ path }) => ({
                        path: fileURLToPath(import.meta.resolve(path)),
                    }));
                    build.onResolve({ filter: /^turn-actions-fixture$/u }, () => ({
                        path: 'fixture',
                        namespace: 'fixture',
                    }));
                    build.onLoad({ filter: /.*/u, namespace: 'fixture' }, () => ({
                        loader: 'tsx',
                        contents: `
                        import { createRoot } from ${JSON.stringify(fileURLToPath(import.meta.resolve('react-dom/client')))};
                        import { TranscriptRenderProvider } from ${JSON.stringify(`${import.meta.dir}/chat-transcript-render-context.tsx`)};
                        import { InlineReplyHoverProvider } from ${JSON.stringify(`${import.meta.dir}/inline-reply-action.tsx`)};
                        import { TurnActions } from ${JSON.stringify(`${import.meta.dir}/turn-actions.tsx`)};
                        const row = {
                            id: 'msg_1', kind: 'message', actor: null, connectsToNext: false,
                            connectsToPrevious: false, isFirstInGroup: true,
                            message: { id: 'msg_1', content: 'Hello', reactions: [], sender: 'Zach',
                                senderType: 'user', sourceSessionKey: '', timestamp: '2026-12-04T12:46:00Z' }
                        };
                        const context = {
                            canRequestMention: false,
                            conversationLayout: { showAgentIdentity: true, showHumanIdentity: true },
                            defaultOpenWorkGroups: false, flashMessageId: null, hiddenCount: 0,
                            repliedRunIds: new Set(),
                            onSelectInlineReply: () => {},
                            onToggleReaction: () => {},
                        };
                        const hover = { clear: () => {}, row, setHoveredMessageId: () => {} };
                        createRoot(document.getElementById('root')).render(
                            <TranscriptRenderProvider value={context}>
                                <InlineReplyHoverProvider state={hover}>
                                    <button type="button">Before</button>
                                    <TurnActions context={context} row={row} timestamp={null} />
                                    <button type="button">After</button>
                                </InlineReplyHoverProvider>
                            </TranscriptRenderProvider>
                        );
                    `,
                    }));
                },
            },
        ],
    });
    if (!result.success) {
        throw new AggregateError(result.logs, 'Could not build turn actions fixture');
    }
    const bundle = await new Response(result.outputs[0]).text();
    server = Bun.serve({
        fetch: (request) =>
            new URL(request.url).pathname === '/fixture.js'
                ? new Response(bundle, { headers: { 'content-type': 'application/javascript' } })
                : new Response(
                      '<div id="root"></div><script type="module" src="/fixture.js"></script>',
                      { headers: { 'content-type': 'text/html' } }
                  ),
        port: 0,
    });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('tabbing through the hover pill visits each action once, and focus still shows its label', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.getByRole('button', { name: 'Before' }).focus();

        const visited: string[] = [];
        for (let step = 0; step < 7; step += 1) {
            await page.keyboard.press('Tab');
            visited.push(
                await page.evaluate(
                    () =>
                        document.activeElement?.getAttribute('aria-label') ??
                        document.activeElement?.textContent ??
                        ''
                )
            );
        }

        expect(visited).toEqual([
            'React with 👍',
            'React with ❤️',
            'React with 😂',
            'React with 💯',
            'Copy',
            'Reply',
            'After',
        ]);

        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        await page.getByText('Copy', { exact: true }).waitFor();
    } finally {
        await page.close();
    }
});
