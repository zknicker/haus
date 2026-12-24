import type { HausDatabase } from '../postgres/connection.ts';
import { reposTable } from '../postgres/schema.ts';

const repositories = [
    'zknicker/agents',
    'zknicker/dotfiles',
    'zknicker/haus',
    'zknicker/haus-docs',
    'zknicker/lint',
    'zknicker/merchbase',
    'zknicker/punchpress',
    'zknicker/rankwrangler',
    'zknicker/sprinkles',
];

export async function seedDevelopmentRepos(db: HausDatabase, { serverId }: { serverId: string }) {
    await db
        .insert(reposTable)
        .values(repositories.map((repository) => ({ repository, serverId })))
        .onConflictDoNothing();
}
