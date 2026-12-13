import type { Page } from '@playwright/test';

export async function openFocusTab(page: Page) {
    const context = page.context();
    const other = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    const focus = async () => {
        await page.bringToFront();
        await page.waitForFunction(() => document.hasFocus());
    };
    await focus();
    return {
        async blur() {
            await other.bringToFront();
            await page.waitForFunction(() => !document.hasFocus());
        },
        async close() {
            await other.close();
            await focus();
            await session.detach();
        },
        focus,
    };
}
