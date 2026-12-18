import { join } from 'node:path';
import { expect, type Locator } from '@playwright/test';

export async function reviewStickers(turn: Locator, choice: Locator, output: string) {
    const page = turn.page();
    const freeze = await page.addStyleTag({
        content: '.reaction-sticker * { animation-play-state: paused !important; }',
    });
    await choice.click();
    await page.mouse.move(0, 0);
    const sticker = turn.locator('.reaction-sticker[data-stamping]');
    await expect(sticker).toBeVisible();
    await expect(choice).toBeHidden();
    const box = await sticker.boundingBox();
    if (!box) {
        throw new Error('Missing reaction target');
    }
    const clip = { x: box.x - 82, y: box.y - 82, width: 188, height: 188 };
    for (const ms of [65, 338, 455, 1250]) {
        await sticker.evaluate((button, time) => {
            const motions = button.getAnimations({ subtree: true });
            if (
                !motions.some(
                    (a) => a instanceof CSSAnimation && a.animationName === 'reaction-stamp'
                )
            ) {
                throw new Error('Missing reaction stamp');
            }
            for (const animation of motions) {
                animation.currentTime = time;
            }
        }, ms);
        await page.screenshot({ path: join(output, 'stamp-' + ms + '.png'), clip, scale: 'css' });
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(sticker).toHaveCSS('--reaction-diecut', '#fff');
    await page.screenshot({ path: join(output, 'stamp-light.png'), clip, scale: 'css' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(sticker).toHaveCSS('--reaction-diecut', '#0a0a0b');
    await freeze.evaluate((node) => {
        node.parentNode?.removeChild(node);
    });
}
