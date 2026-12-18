import { join } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { createAppTestFixture } from '../support/app-session.ts';
import { createChannelAgent } from '../support/channel-agent.ts';
import {
    assertOpaqueId,
    captainRow,
    openChannel,
    openNewMenuItem,
    runPsql,
} from '../support/server.ts';
import { reviewControls } from './gallery-controls.ts';
import { referenceCorner, sidebarCorners } from './gallery-corners.ts';
import {
    captureReviewModel,
    captureReviewPicker,
    type ReviewMenuOptions,
    seedReviewPickers,
} from './gallery-picker-review.ts';
import { reviewGallery } from './gallery-report.ts';
import { reviewSearch } from './gallery-search.ts';
import { reviewStickers } from './gallery-stickers.ts';
import { parity } from './journey.ts';

const message = 'The unread badges are in.';
const question = 'When should we send the invite?';

parity('gallery.review', async (run) => {
    return run.electron(async (page, app) => {
        const { databaseUrl, accessToken, userId } = await createAppTestFixture();
        const sql = (q: string) => runPsql(databaseUrl, q);
        const [serverId, slug] = sql('select id,slug from servers limit 1').split('|');
        assertOpaqueId(serverId);
        assertOpaqueId(userId);
        sql(`insert into server_memberships(id,server_id,user_id,role)
        values('mem_gallery','${serverId}','${userId}','admin');
        update server_memberships set handle='reviewer' where user_id in
        (select id from users where auth_subject='dev:haus:owner') and server_id='${serverId}'`);
        const agent = await createChannelAgent({
            databaseUrl,
            serverId,
            slug,
            token: accessToken,
            channelName: 'all',
        });
        seedReviewPickers(sql, serverId, agent.computerId);
        await agent.send(message, 'review-message');
        await agent.ask({
            addresseeHandle: 'reviewer',
            evidence: 'The beta is ready for the first 25 people.',
            nonce: 'review-question',
            question,
            options: ['Friday afternoon', 'Monday morning'],
            recommendedIndex: 0,
        });

        await page.reload();
        await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' });
        const metrics: Record<string, number> = {};
        const menus: Record<string, ReviewMenuOptions> = {};
        const capture = async (name: string, target: Locator, padding = 20, anchor?: Locator) => {
            await expect(target).toBeInViewport();
            await page.evaluate(async () => {
                await new Promise(requestAnimationFrame);
                await Promise.allSettled(
                    document
                        .getAnimations()
                        .filter((a) => Number(a.effect?.getComputedTiming().endTime) < 1000)
                        .map((a) => a.finished)
                );
            });
            if (['tabs', 'message', 'decision', 'inbox', 'reactions', 'color'].includes(name)) {
                Object.assign(metrics, await referenceCorner(name, target));
            }
            const rect = await target.boundingBox();
            if (!rect) {
                throw new Error('Missing rendered ' + name);
            }
            const origin = await anchor?.boundingBox();
            if (origin && (name === 'reactions' || name.startsWith('model'))) {
                metrics[name + 'End'] = rect.x + rect.width - origin.x - origin.width;
                metrics[name + 'Above'] = Number(rect.y + rect.height <= origin.y);
                metrics[name + 'Gap'] = Math.max(
                    origin.y - rect.y - rect.height,
                    rect.y - origin.y - origin.height
                );
                metrics[name + 'RoomBelow'] =
                    (await page.evaluate(() => innerHeight)) - origin.y - origin.height;
                metrics[name + 'RoomAbove'] = origin.y;
            }
            const content = origin ? union(rect, origin) : rect;
            const measured = name === 'code' ? content : rect;
            metrics[name + 'Width'] = measured.width;
            metrics[name + 'Height'] = measured.height;
            const clip = await bounds(page, content, padding);
            await page.screenshot({ path: join(run.output, name + '.png'), clip, scale: 'css' });
        };
        const header = page.locator('.capy-sidebar-header');
        await capture('sidebar', header, 0);
        Object.assign(metrics, await sidebarCorners(header));
        await captainRow(page, 'Blippy').click();
        const active = page
            .locator('.workspace-tab[data-active=true]')
            .filter({ hasText: 'Blippy' });
        await expect(active.locator('img')).toBeVisible();
        await active.hover();
        await capture('tabs', active, 38);
        Object.assign(
            metrics,
            await referenceCorner('tabClose', active.locator('.workspace-tab__action .button')),
            await referenceCorner(
                'tabMark',
                active.locator('.workspace-tab__mark > *').filter({ has: page.locator('img') })
            )
        );

        await openChannel(page, 'product');
        await openNewMenuItem(page, 'New task');
        const home = page.locator('.home-composer__pickers');
        for (const [name, items] of [
            ['home', ['No repo', 'haus/haus', 'haus/website']],
            ['device', ['Development Mac', 'Studio Mac', 'MacBook Pro', 'Cloud']],
        ] as const) {
            const picker = home.getByRole('button').filter({ hasText: items[0] });
            await picker.hover();
            await capture(name, home);
            metrics[name + 'Inset'] = await picker.evaluate((el) => {
                const icon = el.querySelector('svg');
                if (!icon) {
                    throw new Error('Missing picker icon');
                }
                return icon.getBoundingClientRect().left - el.getBoundingClientRect().left;
            });
            const menu = name + '-menu';
            menus[menu] = await captureReviewPicker({
                capture,
                items: [...items],
                metrics,
                name: menu,
                page,
                picker,
            });
        }
        menus.model = await captureReviewModel(page, capture);
        await openChannel(page, 'all');
        const bubble = page.getByText(message, { exact: true });
        await bubble.click();
        await expect(bubble.locator('input, textarea, [contenteditable=true]')).toHaveCount(0);
        const turn = page.locator('.chat-transcript-turn').filter({ has: bubble });
        await expect(turn.locator('[data-turn-actions]')).toHaveCSS('opacity', '1');
        await capture('message', page.locator('.transcript-bubble').filter({ has: bubble }), 60);
        await bubble.click({ button: 'right' });
        const menu = page.getByRole('menu').filter({ hasText: 'Copy message' });
        await expect(menu).toBeVisible();
        const quick = page.getByRole('toolbar', { name: 'Add reaction' });
        await capture('context', page.getByRole('dialog').filter({ has: quick }));
        const add = quick.getByRole('button', { name: 'Add reaction' });
        await add.click();
        const grid = page.getByRole('listbox').filter({ has: page.locator('[data-key="😍"]') });
        await expect(grid).toBeVisible();
        await capture(
            'reactions',
            page.locator('.emoji-picker__popover').filter({ has: grid }),
            13,
            add
        );
        await page.keyboard.press('Escape');
        await expect(grid).toHaveCount(0);
        await expect(menu).toBeVisible();
        await add.click();
        await reviewStickers(turn, grid.locator('[data-key="👍"]'), run.output);
        await expect(menu).toBeHidden();
        const decision = page.locator('.transcript-bubble').filter({ hasText: question });
        await page.mouse.move(0, 0);
        await capture('decision', decision);
        Object.assign(
            metrics,
            await referenceCorner(
                'decisionAction',
                decision.getByRole('button', { name: /Friday afternoon/ })
            )
        );
        await decision.getByRole('button', { name: 'Write a reply' }).click();
        await capture('answer', decision);
        await decision.getByRole('button', { name: 'Cancel' }).click();
        const shell = await app.browserWindow(page);
        const size = await shell.evaluate((window) => window.getContentSize());
        await shell.evaluate((window) => window.setContentSize(1512, 960));
        await page.keyboard.press('Alt+Meta+Digit1');
        const inbox = page.locator('.decision-card').filter({ hasText: question });
        await capture('inbox', inbox);
        Object.assign(
            metrics,
            await referenceCorner('inboxBand', inbox.locator('.card__header')),
            await referenceCorner(
                'inboxAction',
                inbox.getByRole('button', { name: /Friday afternoon/ })
            )
        );
        await shell.evaluate((window, [w, h]) => window.setContentSize(w, h), size);
        await page
            .locator('[data-slot="hover-card-trigger"]')
            .filter({ hasText: 'Finished turns: add keyboard shortcuts to the Inbox' })
            .click({ timeout: 5000 });
        await expect(page).toHaveURL(/tasks\//u);
        await expect(page.locator('[data-message-id]').first()).toBeVisible();
        const activity = page.locator('.disclosure').filter({ hasText: 'Worked for' }).last();
        const target = activity.getByText(/Worked for/u).first();
        await capture('task', activity);
        const opening = await trace(activity, target);
        await capture('expanded', activity);
        const closing = await trace(activity, target);
        await page.evaluate((server) => {
            location.hash = '/s/' + server + '/settings/appearance';
        }, slug);
        await page.getByRole('button', { name: 'Create theme' }).click({ timeout: 8000 });
        await page.getByRole('button', { name: 'Pick accent color' }).click({ timeout: 8000 });
        const hex = page.getByRole('textbox', { name: 'Accent hex' });
        await expect(hex).toBeVisible();
        await capture('color', page.locator('.color-picker__popover'), 42);
        await page.keyboard.press('Escape');
        await expect(hex).toBeHidden();
        await reviewSearch(page, capture, slug);
        Object.assign(metrics, await reviewControls(page, capture));
        return reviewGallery(run.output, { metrics, menus, opening, closing }, app);
    });
});

async function trace(activity: Locator, target: Locator) {
    const timeline = await activity.evaluateHandle((element) => {
        const panel = element.querySelector(':scope > [aria-hidden]');
        if (!panel) {
            throw new Error('Missing disclosure panel');
        }
        const samples: { ms: number; height: number }[] = [];
        const ended = new Promise<typeof samples>((resolve) => {
            element.addEventListener(
                'click',
                () => {
                    const start = performance.now();
                    const sample = () => {
                        const ms = Math.round(performance.now() - start);
                        samples.push({ ms, height: panel.getBoundingClientRect().height });
                        if (ms >= 350) {
                            resolve(samples);
                        } else {
                            requestAnimationFrame(sample);
                        }
                    };
                    sample();
                },
                { once: true }
            );
        });
        return { ended };
    });
    await target.click();
    const samples = await timeline.evaluate((frame) => frame.ended);
    await timeline.dispose();
    const start = samples[0].height;
    const end = samples.at(-1)!.height;
    expect(Math.abs(start - end)).toBeGreaterThan(0);
    expect(
        samples.some(
            ({ height }) => height > Math.min(start, end) && height < Math.max(start, end)
        ),
        'Missing intermediate frame'
    ).toBe(true);
    return samples;
}

async function bounds(page: Page, rect: Rect, padding: number) {
    const size = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    const x = Math.max(0, Math.floor(rect.x - padding));
    const y = Math.max(0, Math.floor(rect.y - padding));
    return {
        x,
        y,
        width: Math.min(size.w, Math.ceil(rect.x + rect.width + padding)) - x,
        height: Math.min(size.h, Math.ceil(rect.y + rect.height + padding)) - y,
    };
}

interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

function union(a: Rect, b: Rect) {
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    return {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y,
    };
}
