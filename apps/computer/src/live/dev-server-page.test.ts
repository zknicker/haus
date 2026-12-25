import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { detectChromeApplications } from '../browser/chrome-detection.ts';
import { disconnectBrowserService } from '../browser/service.ts';
import { makeDaemonRuntime } from '../daemon-runtime.ts';
import { connectHeadlessChrome, viewDevServer } from './dev-server-page.fixture.ts';
import { jpegPixels } from './jpeg-pixels.ts';

const applications = await detectChromeApplications();
const displays = applications
    .slice(0, 1)
    .flatMap((application) => [1, 2].map((displayScale) => ({ application, displayScale })));

describe.each(displays)(
    'on a display with scale $displayScale',
    ({ application, displayScale }) => {
        const runtime = makeDaemonRuntime();
        let chrome: Awaited<ReturnType<typeof connectHeadlessChrome>>;

        beforeAll(async () => {
            chrome = await connectHeadlessChrome(application, displayScale, runtime);
        });
        afterAll(async () => {
            await disconnectBrowserService();
            await chrome?.close();
            await runtime.dispose();
        });

        test('the first frame has the viewer’s size and pixels', async () => {
            await using view = viewDevServer(chrome.browserRoot, {
                height: 900,
                scale: 2,
                width: 700,
            });
            const first = await view.frame();

            expect(first).toMatchObject({ height: 900, width: 700 });
            expect(jpegPixels(first.data)).toEqual({ height: 1800, width: 1400 });
            expect(await view.report(700)).toMatchObject({ height: 900, ratio: 2 });
        });

        test('a size sent while the page opens is the size it opens with', async () => {
            await using view = viewDevServer(chrome.browserRoot, {
                height: 900,
                scale: 2,
                width: 700,
            });
            view.act({ height: 640, kind: 'resize', scale: 1, width: 520 });
            view.act({ height: 640, kind: 'resize', scale: 1, width: 540 });

            expect(jpegPixels((await view.frame({ height: 640, width: 540 })).data)).toEqual({
                height: 640,
                width: 540,
            });
            expect(await view.report(540)).toMatchObject({ height: 640, ratio: 1 });
            expect(view.events.filter(({ kind }) => kind === 'error')).toEqual([]);
        });

        test('a click lands where the person pressed, also after a resize', async () => {
            await using view = viewDevServer(chrome.browserRoot);
            const press = (x: number, y: number) => {
                const at = { button: 0, kind: 'pointer', x, y } as const;
                view.act({ event: { ...at, buttons: 1, phase: 'down' }, kind: 'input' });
                view.act({ event: { ...at, buttons: 0, phase: 'up' }, kind: 'input' });
            };
            await view.report(1280);
            await view.frame({ height: 800, width: 1280 });
            press(0.5, 0.25);
            expect(await view.report(1280, 'click')).toMatchObject({ height: 800, x: 640, y: 200 });

            view.act({ height: 1000, kind: 'resize', scale: 2, width: 540 });
            await view.report(540);
            await view.frame({ height: 1000, width: 540 });
            press(0.8, 0.9);
            expect(await view.report(540, 'click')).toMatchObject({ height: 1000, x: 432, y: 900 });
        });

        test('a drag shows the page only the sizes it had time for, and ends on the last', async () => {
            await using view = viewDevServer(chrome.browserRoot, {
                height: 800,
                scale: 2,
                width: 600,
            });
            await view.report(600);
            await view.frame({ height: 800, width: 600 });
            for (let width = 601; width <= 900; width += 1) {
                view.act({ height: 800, kind: 'resize', scale: 2, width });
            }
            expect(jpegPixels((await view.frame({ height: 800, width: 900 })).data)).toEqual({
                height: 1600,
                width: 1800,
            });
            await view.report(900);

            const between = view.reports.filter(
                ({ kind, width }) => kind === 'resize' && width > 601 && width < 900
            );
            expect(between).toEqual([]);
        });

        test('the largest window keeps its layout in a frame that can be streamed', async () => {
            await using view = viewDevServer(chrome.browserRoot, {
                height: 4096,
                scale: 2,
                width: 4096,
            });
            const pixels = jpegPixels((await view.frame({ height: 4096, width: 4096 })).data);

            expect(pixels.height * pixels.width).toBeLessThan(4_600_000);
            expect(await view.report(4096)).toMatchObject({ height: 4096, ratio: 2 });
        });
    }
);
