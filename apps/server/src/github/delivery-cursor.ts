import { eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubDeliveryCursorTable } from '../postgres/schema.ts';

const initialLookbackMs = 10 * 60 * 1000;

export type GithubDeliveryCursor = typeof githubDeliveryCursorTable.$inferSelect;

export async function readGithubDeliveryCursor(
    db: HausDatabase,
    input: { appId: number; now: Date }
): Promise<GithubDeliveryCursor> {
    await db
        .insert(githubDeliveryCursorTable)
        .values({
            appId: input.appId,
            watermark: new Date(input.now.getTime() - initialLookbackMs),
        })
        .onConflictDoNothing({ target: githubDeliveryCursorTable.appId });
    const [cursor] = await db
        .select()
        .from(githubDeliveryCursorTable)
        .where(eq(githubDeliveryCursorTable.appId, input.appId))
        .limit(1);
    if (!cursor) {
        throw new Error(`The GitHub delivery cursor for App ${input.appId} is missing.`);
    }
    return cursor;
}

export async function recordGithubDeliveryGap(
    db: HausDatabase,
    input: { appId: number; from: Date; to: Date }
): Promise<void> {
    await db
        .update(githubDeliveryCursorTable)
        .set({ gapFrom: input.from, gapTo: input.to })
        .where(eq(githubDeliveryCursorTable.appId, input.appId));
}

export async function advanceGithubDeliveryCursor(
    db: HausDatabase,
    input: { appId: number; sweptAt: Date; watermark: Date }
): Promise<void> {
    await db
        .update(githubDeliveryCursorTable)
        .set({ lastSweptAt: input.sweptAt, watermark: input.watermark })
        .where(eq(githubDeliveryCursorTable.appId, input.appId));
}
