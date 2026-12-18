import { expect, type Locator, type Page } from '@playwright/test';
import { assertOpaqueId } from '../support/server.ts';

export interface ReviewMenuOptions {
    items: string[];
    selected: string;
}

export function seedReviewPickers(
    sql: (query: string) => string,
    serverId: string,
    computerId: string
) {
    assertOpaqueId(serverId);
    assertOpaqueId(computerId);
    sql(`
        insert into model_connections(id,server_id,label,provider,auth_kind,position,sealed_credential)
        values ('mc_gallery','${serverId}','Gallery catalog','chatgpt','oauth',0,'{}'::jsonb);
        update computers set
            reported_inventory = reported_inventory || '{"name":"Studio Mac"}'::jsonb,
            created_at = (select created_at - interval '1 second' from computers
                where server_id = '${serverId}' and reported_inventory ->> 'name' = 'Development Mac')
            where id = '${computerId}';
        insert into computers (id, server_id, attached_by_user_id, credential_hash, created_at, reported_inventory)
            select computer.id, source.server_id, source.attached_by_user_id, repeat(computer.hash, 64),
                source.created_at - computer.age, source.reported_inventory || jsonb_build_object('name', computer.label)
            from computers source cross join
                (values ('cmp_galleryMacBook01', '1', interval '1 second', 'MacBook Pro'),
                        ('cmp_galleryCloud0001', '2', interval '2 seconds', 'Cloud')) as computer(id, hash, age, label)
            where source.id = '${computerId}';
        insert into repos (server_id, repository)
            values ('${serverId}', 'haus/haus'), ('${serverId}', 'haus/website');
    `);
}

export async function captureReviewModel(
    page: Page,
    capture: (name: string, target: Locator, padding: number, anchor: Locator) => Promise<void>
) {
    const trigger = page.locator('.home-composer .model-selector__trigger');
    await expect(trigger).toContainText('GPT-5.6 Sol');
    await trigger.click();
    const panel = page.locator('.model-selector__popover');
    const search = panel.getByPlaceholder('Search models');
    await expect(search).toBeFocused();
    const options = panel.getByRole('option');
    await expect(options.filter({ hasText: 'GPT-5.6 Terra' })).toBeVisible();
    await page.mouse.move(0, 0);
    await capture('model', panel, 14, trigger);
    const items = (await options.allTextContents()).map((label) => label.trim());
    const selected = (await panel.getByRole('option', { selected: true }).innerText()).trim();
    await expect(panel.getByRole('option', { name: 'Opus' })).toBeDisabled();
    await search.fill('absent');
    await expect(panel.locator('[data-slot="model-selector-item"]')).toHaveCount(0);
    await expect(panel).toContainText('No models match');
    await capture('model-empty', panel, 14, trigger);
    await expect(panel.getByRole('slider', { name: 'Effort' })).toBeVisible();
    await search.fill('terra');
    await expect(options).toHaveCount(1);
    await search.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(panel).toBeHidden();
    await expect(trigger).toContainText('GPT-5.6 Terra');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await panel.getByRole('option', { name: 'GPT-5.6 Sol' }).click();
    await expect(panel).toBeHidden();
    await expect(trigger).toContainText('GPT-5.6 Sol');
    return { items, selected } satisfies ReviewMenuOptions;
}

export async function captureReviewPicker({
    capture,
    items,
    metrics,
    name,
    page,
    picker,
}: {
    capture: (name: string, target: Locator, padding: number, anchor?: Locator) => Promise<void>;
    items: string[];
    metrics: Record<string, number>;
    name: string;
    page: Page;
    picker: Locator;
}) {
    const id = await picker.getAttribute('id');
    if (!id) {
        throw new Error('InlineSelect trigger has no ID');
    }
    const trigger = page.locator(`[id="${id}"]`);
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const list = page.getByRole('listbox').filter({
        has: page.getByRole('option', { exact: true, name: items[0] }),
    });
    const options = list.getByRole('option');
    await expect(options).toHaveText(items);
    const selection = list.getByRole('option', { selected: true });
    await expect(selection).toHaveText(items[0]);
    const selected = (await selection.innerText()).trim();
    const popover = page.locator('.inline-select__popover').filter({ has: list });
    await capture(name, popover, 14, trigger);
    if (name === 'home-menu') {
        const anchor = await trigger.boundingBox();
        const panel = await popover.boundingBox();
        if (!(anchor && panel)) {
            throw new Error('Missing InlineSelect anchor or popover');
        }
        metrics[name + 'Start'] = panel.x - anchor.x;
        metrics[name + 'Gap'] = panel.y - anchor.y - anchor.height;
    }

    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.press('ArrowDown');
    await expect(list).toBeVisible();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(list).toBeHidden();
    await expect(trigger).toContainText(items.at(-1)!);
    await expect(trigger).toBeFocused();
    if (name === 'device-menu') {
        await capture('device-selected', page.locator('.home-composer__pickers'), 20);
    }

    await trigger.click();
    await list.getByRole('option', { exact: true, name: selected }).click();
    await expect(list).toBeHidden();
    await expect(trigger).toContainText(selected);

    await trigger.click();
    await page.mouse.click(8, 60);
    await expect(list).toBeHidden();
    await expect(trigger).toContainText(selected);
    return { items, selected } satisfies ReviewMenuOptions;
}
