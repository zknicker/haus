import { join } from 'node:path';
import { type ElectronApplication, expect, type Locator, type Page } from '@playwright/test';
import { referenceCorner } from './gallery-corners.ts';

type Capture = (name: string, target: Locator, padding?: number, anchor?: Locator) => Promise<void>;

export async function reviewControls(page: Page, capture: Capture) {
    const origin = new URL(page.url()).origin;
    await page.goto(`${origin}/#/computer/login`);
    const code = page.getByLabel('Device login code', { exact: true });
    await expect(code).toBeAttached({ timeout: 10_000 });
    await code.focus();
    await page.keyboard.type('ab12');
    await expect(code).toHaveValue('AB12');
    const slots = page.locator('[data-slot="input-otp-slot"]');
    await expect(slots).toHaveCount(8);
    await code.blur();
    await capture('code', slots.first(), 12, slots.last());
    await code.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.type('z');
    await expect(code).toHaveValue('AB1Z');

    await page.goto(`${origin}/e2e/nova/controls.html`);
    const buttons = page.getByRole('button', { name: 'Continue', exact: true });
    const action = buttons.first();
    const disabled = buttons.last();
    const count = page.locator('output');
    const toggle = page.getByRole('switch', { name: 'Notify when needed' });
    const track = page.locator('[data-slot="switch-control"]');
    const device = page.getByRole('link', { name: /Studio Mac/u });
    await expect(buttons).toHaveCount(2);
    await expect(disabled).toBeDisabled();
    await page.mouse.move(8, 8);
    await capture('button', action, 8);
    const buttonCorner = await referenceCorner('button', action);
    await capture('disabled', disabled, 8);
    await page.keyboard.press('Tab');
    await expect(action).toBeFocused();
    await capture('focus', action, 8);
    await page.keyboard.down('Space');
    await expect(count).toHaveText('0');
    await expect(action).toHaveAttribute('data-pressed', 'true');
    await page.keyboard.up('Space');
    await expect(count).toHaveText('1');
    await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
    await expect(toggle).toBeChecked();
    await capture('switch', track, 8);
    await page.keyboard.press('Space');
    await expect(toggle).not.toBeChecked();
    await toggle.blur();
    await capture('off', track, 8);
    const switchCorner = await referenceCorner('switch', track);
    await track.click();
    await expect(toggle).toBeChecked();

    await action.hover();
    await capture('hover', action, 8);
    const hoverCorner = await referenceCorner('hover', action);
    await page.mouse.down();
    await expect(action).toHaveAttribute('data-pressed', 'true');
    await capture('press', action, 8);
    await page.mouse.move(8, 8);
    await page.mouse.up();
    await expect(count).toHaveText('1');
    await action.hover();
    await page.mouse.down();
    await page.mouse.move(8, 8);
    await action.hover();
    await page.mouse.up();
    await expect(count).toHaveText('2');

    await device.hover();
    await capture('device-hover', device, 10);
    await page.mouse.down();
    await capture('device-press', device, 10);
    await page.mouse.up();
    await expect(page).toHaveURL(/#device$/u);
    return { ...buttonCorner, ...switchCorner, ...hoverCorner };
}

export async function measureButtonWidths(app: ElectronApplication, output: string) {
    const [hover, press, nativeHover, nativePress] = await app.evaluate(
        ({ nativeImage }, paths) =>
            paths.map((path) => {
                const image = nativeImage.createFromPath(path);
                const { width, height } = image.getSize();
                const start = Math.floor(height / 2) * width * 4;
                const row = image.toBitmap().subarray(start, start + width * 4);
                return row.filter((blue, i) => i % 4 === 0 && blue > 127).length;
            }),
        ['hover.png', 'press.png', 'native/hover.png', 'native/press.png'].map((path) =>
            join(output, path)
        )
    );
    expect(press).toBeLessThan(hover);
    expect(nativePress).toBeLessThan(nativeHover);
    expect(Math.abs(nativePress / 2 - press)).toBeLessThanOrEqual(1);
    return { hover, press, nativeHover: nativeHover / 2, nativePress: nativePress / 2 };
}
