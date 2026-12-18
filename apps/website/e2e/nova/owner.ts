import { appSessionSchema } from '@haus/api/app-session';
import { expect, type Page } from '@playwright/test';
import { captainRow, createClient } from '../support/server.ts';
import { type Run, setupPeer } from './journey.ts';

export async function setupOwner(run: Run) {
    const fixture = await setupPeer();
    const response = await fetch(`http://127.0.0.1:${run.port}/auth/dev/session`);
    expect(response.ok).toBe(true);
    const session = appSessionSchema.parse(await response.json());
    expect(session.user.id).toBe(fixture.owner);
    return { ...fixture, client: createClient(session.accessToken) };
}

export async function openProfile(page: Page, name: string) {
    await captainRow(page, name).click({ button: 'right' });
    const profile = page.getByRole('menuitem', { name: 'Profile', exact: true });
    await expect(profile).toBeEnabled();
    await profile.click();
    const dialog = page.getByRole('dialog', { name: 'Captain' });
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue(name);
}
