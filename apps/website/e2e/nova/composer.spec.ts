import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { compareComposerPixels } from './composer-pixels.ts';
import { checkRecovery } from './composer-recovery.ts';
import { writeComposerReplay } from './composer-report.ts';
import { parity } from './journey.ts';

const samples = Array.from({ length: 21 }, (_, index) => index * 15);
type Frame = Awaited<ReturnType<typeof geometry>>;
type Recording = Record<'compact' | 'expand' | 'collapse' | 'instant' | 'lines', Frame[]>;

parity('chat.composer', (run) =>
    run.electron(async (page, app) => {
        await openChannel(page, 'all');
        const editor = page.getByRole('textbox', { name: 'Message all' });
        const shell = page
            .locator('.chat-composer-dock .prompt-input__shell')
            .filter({ has: editor });
        const draft = 'Hello Haus';
        await editor.focus();
        const send = shell.locator('[data-slot="prompt-input-send"]');
        await expect(send).toBeDisabled();
        await send.screenshot({
            path: join(run.output, 'electron-cleared.png'),
            animations: 'disabled',
        });
        await page.keyboard.insertText(draft);
        const b = await shell.boundingBox();
        if (!b) {
            throw new Error('Missing active composer');
        }
        const grab = async (name: string) => {
            const frame = await geometry(shell);
            await page.screenshot({
                path: join(run.output, 'electron-' + name + '.png'),
                clip: { x: b.x - 6, y: b.y + b.height - 140, width: b.width + 12, height: 146 },
                caret: 'initial',
            });
            return frame;
        };
        const compact = [await grab('single')];
        const expand = await record(
            shell,
            () => editor.press('Shift+Enter'),
            (t) => grab('expand-' + t)
        );
        const collapse = await record(
            shell,
            () => editor.press('Backspace'),
            (t) => grab('collapse-' + t)
        );
        await expect(editor).toHaveText(draft);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await editor.press('Meta+Enter');
        await expect(editor).toHaveText(draft);
        const command = { lines: await editor.locator('p').count(), frame: await grab('command') };
        if (command.lines > 1) {
            await editor.press('Backspace');
        }
        await editor.press('Shift+Enter');
        await expect(shell).toHaveCSS('height', '113.5px');
        const instant = [await grab('instant')];
        await page.keyboard.insertText('Second line');
        await page.screenshot({ path: join(run.output, 'electron-expanded.png') });
        const editing = await verifyEditing(page, editor, shell, run.output);
        const electron = { compact, expand, collapse, instant, lines: editing.lines };
        writeFileSync(
            join(run.output, 'electron-composer.json'),
            JSON.stringify({ ...electron, command, overflow: editing.overflow }, null, 2)
        );
        const nova = await novaChat<Recording>(run, 'composer', chatMarkers(), {
            width: b.width,
            samples,
            draft,
        });
        await verifyNovaCaptures(app, run.output, [
            'nova-instant.png',
            'nova-interrupted.png',
            'nova-reversed.png',
            'nova-long.png',
        ]);
        const pixels = await compareComposerPixels(app, run.output, samples, electron, nova);

        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const recovered = await checkRecovery(page, run);
        const differences = compare(electron, nova);
        writeComposerReplay(run.output, samples, electron, nova, {
            commandLines: command.lines,
            maxError: Math.max(...Object.values(differences)),
            edgeError: Math.max(pixels.compact.error, pixels.expanded.error),
            wideHeight: editing.widened.height,
            longCropped: editing.overflow.top < 0,
        });
        const livePacing = existsSync(join(run.output, 'nova-pacing.json'));
        expect(livePacing).toBe(process.env.NOVA_LIVE_PACING === '1');
        return { samples, differences, pixels, recovered, editing, command, livePacing };
    })
);

async function verifyEditing(page: Page, editor: Locator, shell: Locator, output: string) {
    await editor.fill('A💡B');
    await expect(editor).toHaveText('A💡B');
    await editor.locator('p').evaluate((p) => {
        const text = p.firstChild;
        if (!text) {
            throw new Error('Missing editor text');
        }
        window.getSelection()?.setBaseAndExtent(text, 1, text, 3);
    });
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('💡');
    await editor.press('Shift+Enter');
    await expect(editor.locator('p')).toHaveText(['A', 'B']);
    await editor.fill('wrap this '.repeat(14));
    await expect(shell).toHaveCSS('height', '46px');
    const size = await page.evaluate(() => ({
        width: window.innerWidth,
        height: window.innerHeight,
    }));
    await page.setViewportSize({ ...size, width: 1100 });
    await expect
        .poll(() => shell.evaluate((el) => el.getBoundingClientRect().height))
        .toBeGreaterThan(46);
    const narrow = await geometry(shell);
    await page.setViewportSize(size);
    await expect
        .poll(() => shell.evaluate((el) => el.getBoundingClientRect().width))
        .toBeGreaterThan(narrow.width);
    const widened = await geometry(shell);
    await editor.fill('Line 1');
    await expect(shell).toHaveCSS('height', '46px');
    const lines = [await geometry(shell)];
    for (let i = 2; i <= 7; i++) {
        await editor.press('Shift+Enter');
        await page.keyboard.insertText('Line ' + i);
        await expect(editor.locator('p')).toHaveCount(i);
        lines.push(await geometry(shell));
    }
    const long = Array.from({ length: 49 }, (_, index) => 'Line ' + (index + 1)).join('\n');
    await editor.fill(long);
    await editor.press('Meta+ArrowDown');
    await expect(editor).toContainText('Line 49');
    const overflow = await shell.evaluate((el) => {
        const { height, top, bottom } = el.getBoundingClientRect();
        return { height, top, bottom, viewport: window.innerHeight };
    });
    await page.screenshot({ path: join(output, 'electron-long.png') });
    await editor.fill('');
    await expect(editor).toHaveText('');
    await expect(shell).toHaveCSS('height', '46px');
    return { narrow, widened, lines, overflow };
}

function geometry(shell: Locator) {
    return shell.evaluate((element) => {
        const box = (selector: string) => {
            const target = element.querySelector(selector);
            if (!target) {
                throw new Error('Missing ' + selector);
            }
            return target;
        };
        const roundness = (target: Element) => {
            const shape = getComputedStyle(target).getPropertyValue('corner-top-left-shape');
            if (shape === 'round' || shape === 'superellipse(1)') {
                return 1;
            }
            if (shape === 'superellipse(1.5)') {
                return 0;
            }
            throw new Error('Unexpected composer curve ' + shape);
        };
        const radius = (target: Element) => {
            const { width, height } = target.getBoundingClientRect();
            return Math.min(
                Number.parseFloat(getComputedStyle(target).borderTopLeftRadius),
                width / 2,
                height / 2
            );
        };
        const { bottom, height, left, right, width } = element.getBoundingClientRect();
        const text = box('[role="textbox"]').getBoundingClientRect();
        const action = box('[data-slot="prompt-input-action"]');
        const attach = action.getBoundingClientRect();
        const button = box('[data-slot="prompt-input-send"]');
        const send = button.getBoundingClientRect();
        return {
            height,
            width,
            radius: Number.parseFloat(getComputedStyle(element).borderTopLeftRadius),
            roundness: roundness(element),
            attachRadius: radius(action),
            attachRoundness: roundness(action),
            sendRadius: radius(button),
            sendRoundness: roundness(button),
            textX: text.left - left,
            textY: bottom - text.top,
            attachX: attach.left - left,
            attachY: bottom - attach.bottom,
            sendX: right - send.right,
            sendY: bottom - send.bottom,
        };
    });
}

async function record(
    shell: Locator,
    press: () => Promise<void>,
    grab: (time: number) => Promise<Frame>
) {
    const motions = await shell.evaluateHandle((element) => {
        const captured: Animation[] = [];
        const poll = () => {
            const live = element.getAnimations({ subtree: true });
            if (
                !live.some(
                    (a) =>
                        a.effect instanceof KeyframeEffect &&
                        a.effect.getKeyframes().some((k) => 'height' in k)
                )
            ) {
                requestAnimationFrame(poll);
                return;
            }
            for (const animation of live) {
                animation.pause();
                animation.currentTime = 0;
                captured.push(animation);
            }
        };
        requestAnimationFrame(poll);
        return captured;
    });
    try {
        await press();
        await expect.poll(() => motions.evaluate((list) => list.length)).toBeGreaterThan(0);
        const frames: Frame[] = [];
        for (const time of samples) {
            await motions.evaluate((list, ms) => {
                for (const animation of list) {
                    animation.currentTime = ms;
                }
            }, time);
            frames.push(await grab(time));
        }
        return frames;
    } finally {
        await motions.evaluate((list) => {
            for (const animation of list) {
                animation.cancel();
            }
        });
        await motions.dispose();
    }
}

function compare(electron: Recording, nova: Recording) {
    const maxima: Record<string, number> = {};
    for (const mode of ['compact', 'expand', 'collapse', 'instant', 'lines'] as const) {
        expect(nova[mode]).toHaveLength(electron[mode].length);
        for (const [i, ref] of electron[mode].entries()) {
            const native = nova[mode][i];
            if (!native) {
                throw new Error('Missing native sample');
            }
            for (const key of Object.keys(ref) as (keyof Frame)[]) {
                if (
                    key === 'roundness' &&
                    (mode === 'expand' || mode === 'collapse') &&
                    i < samples.length - 1
                ) {
                    continue;
                }
                const error = Math.abs(ref[key] - native[key]);
                maxima[key] = Math.max(maxima[key] ?? 0, error);
                expect(
                    error,
                    mode + ' #' + i + ' ' + key + ' ' + ref[key] + ' vs ' + native[key]
                ).toBeLessThan(0.05);
            }
        }
    }
    return maxima;
}
