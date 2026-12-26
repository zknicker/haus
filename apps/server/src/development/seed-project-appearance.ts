import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { projectsTable } from '../postgres/schema.ts';

export async function seedDevelopmentProjectAppearance(
    db: HausDatabase,
    input: { serverId: string }
) {
    for (const [name, appearance] of Object.entries(projectAppearance)) {
        await db
            .update(projectsTable)
            .set(appearance)
            .where(
                and(
                    eq(projectsTable.serverId, input.serverId),
                    eq(projectsTable.name, name),
                    isNull(projectsTable.icon),
                    isNull(projectsTable.color)
                )
            );
    }
}

const projectAppearance: Record<string, { color: string; icon: string }> = {
    general: { color: 'slate', icon: 'Megaphone01Icon' },
    'onboarding-owner': { color: 'amber', icon: 'Key01Icon' },
    product: { color: 'sky', icon: 'Telescope01Icon' },
    'repo-health': { color: 'emerald', icon: 'CommandLineIcon' },
    shop: { color: 'orange', icon: 'ShoppingBag01Icon' },
};
