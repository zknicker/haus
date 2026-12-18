import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { openSettings } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';

interface NovaAppearance {
    mode: string;
    theme: string;
    textSize: string;
    windows: string[];
    editorPoints: number;
    keyboard: boolean;
    pinned: boolean;
    restored: boolean;
    persisted: boolean;
    focusReturned: boolean;
}

const request = { mode: 'dark', pinnedTheme: 'halloween', textSize: 'large' };

parity('settings.appearance', (run) =>
    run.electron(async (page, app) => {
        const root = page.locator('html');
        await openSettings(page);
        await page.getByRole('row', { exact: true, name: 'Appearance' }).click();
        await expect(
            page.getByRole('heading', { exact: true, level: 1, name: 'Appearance' })
        ).toBeVisible();
        const mode = page.getByRole('radiogroup', { name: 'Mode' });
        const theme = page.getByRole('radiogroup', { name: 'Theme' });
        await mode.getByText('Light', { exact: true }).click();
        await expect(root).toHaveAttribute('data-theme', 'light');
        await theme.getByText('Halloween', { exact: true }).click();
        await expect(root).toHaveAttribute('data-color-theme', 'halloween');
        await expect(root).toHaveAttribute('data-theme', 'dark');
        await expect(mode.getByRole('radio').first()).toBeDisabled();
        await theme.getByText('Haus', { exact: true }).click();
        await expect(root).toHaveAttribute('data-theme', 'light');
        await mode.getByText('Dark', { exact: true }).click();
        await page.getByRole('button', { name: /Text size/u }).click();
        await page.getByRole('option', { exact: true, name: 'Large' }).click();
        await expect(root).toHaveAttribute('data-text-size', 'large');
        await page.reload();
        await expect(root).toHaveAttribute('data-theme', 'dark');
        await expect(root).toHaveAttribute('data-text-size', 'large');
        const electron = await storedAppearance(page);
        expect(electron).toEqual({ mode: 'dark', textSize: 'large', theme: 'default' });

        const nova = await novaChat<NovaAppearance>(run, 'appearance', chatMarkers(), request);
        expect(nova).toMatchObject({
            ...electron,
            focusReturned: true,
            keyboard: true,
            persisted: true,
            pinned: true,
            restored: true,
            windows: ['dark', 'dark', 'dark'],
        });
        expect(nova.editorPoints).toBeCloseTo((14 * 14) / 13, 2);
        expect(statSync(join(run.output, 'nova.png')).size).toBeGreaterThan(0);
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        await expect(
            page.getByRole('heading', { exact: true, level: 1, name: 'Appearance' })
        ).toBeVisible();
        return { electron, nova };
    })
);

function storedAppearance(page: Page) {
    return page.evaluate(() => ({
        mode: localStorage.getItem('the-haus-theme'),
        textSize: localStorage.getItem('haus.text-size'),
        theme: localStorage.getItem('haus.color-theme'),
    }));
}
