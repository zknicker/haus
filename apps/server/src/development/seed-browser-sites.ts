import type { HausDatabase } from '../postgres/connection.ts';
import { browserRoutesTable } from '../postgres/schema.ts';
import { browserRoutes } from '../server-browser/browser-target.ts';
import { findDevelopmentComputer } from './seed-computer-attachment.ts';

const domains = ['linkedin.com', 'mail.google.com'];

export async function seedDevelopmentBrowserSites(
    db: HausDatabase,
    { serverId }: { serverId: string }
) {
    const saved = await browserRoutes(db, serverId);
    const computer = await findDevelopmentComputer(db, serverId);
    if (saved.length > 0 || !computer) {
        return;
    }
    await db
        .insert(browserRoutesTable)
        .values(domains.map((domain) => ({ computerId: computer.id, domain, serverId })));
}
