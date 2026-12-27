import type { Trigger, TriggerStatus, WebhookTrigger } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import { retireQueuedItemsByDedupeKeys } from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { triggerFiresTable, triggersTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import {
    hashTriggerSecret,
    mintTriggerSecret,
    requireWebhookTrigger,
    type TriggerClock,
    TriggerNotFoundError,
} from './trigger-model.ts';
import {
    findChannelWithoutTriggerOwner,
    TriggerOwnerOutsideChannelError,
} from './trigger-owner-channel.ts';
import { deriveProblemOnArm, type TriggerProblemEntered } from './trigger-problem-arm.ts';
import { readTrigger } from './trigger-queries.ts';

type Transaction = HausDatabase;

export type TriggerAuthorization = (tx: Transaction) => Promise<unknown>;

export interface TriggerAnchor {
    chatId: string;
    event?: PreparedRealtimeEvent;
    messageId: string | null;
}

export interface CreateTriggerRowInput {
    backgroundInsight?: true;
    createdByUserId: string | null;
    instruction: string | null;
    kind: 'webhook';
    origin: string;
    ownerAgentId: string;
    serverId: string;
    title: string;
}

export async function createTriggerRow(
    db: HausDatabase,
    input: CreateTriggerRowInput,
    resolveAnchor: (tx: Transaction, triggerId: string) => Promise<TriggerAnchor>,
    clock: TriggerClock
) {
    const now = clock.now();
    const secret = mintTriggerSecret();
    const triggerId = createOpaqueId(input.backgroundInsight ? 'trg_insight' : 'trg');
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const anchor = await resolveAnchor(tx, triggerId);
        await tx.insert(triggersTable).values({
            anchorChatId: anchor.chatId,
            anchorMessageId: anchor.messageId,
            createdAt: now,
            createdByUserId: input.createdByUserId,
            id: triggerId,
            instruction: input.instruction,
            kind: input.kind,
            ownerAgentId: input.ownerAgentId,
            secretHash: hashTriggerSecret(secret),
            serverId: input.serverId,
            status: 'armed',
            title: input.title.trim(),
            updatedAt: now,
        });
        return {
            event: anchor.event ?? null,
            secret,
            trigger: requireWebhookTrigger(
                await readTrigger(tx, {
                    origin: input.origin,
                    serverId: input.serverId,
                    triggerId,
                })
            ),
        };
    });
}

export async function setTriggerStatusRow(
    db: HausDatabase,
    input: { origin: string; serverId: string; status: TriggerStatus; triggerId: string },
    authorize: TriggerAuthorization,
    clock: TriggerClock
) {
    let entered: TriggerProblemEntered[] = [];
    const trigger = await writeTrigger(
        db,
        input,
        authorize,
        (current, now) =>
            current.status === input.status
                ? null
                : {
                      disabledAt: input.status === 'disabled' ? now : null,
                      status: input.status,
                  },
        clock,
        async (tx, current, now) => {
            if (input.status === 'armed') {
                const channel = await findChannelWithoutTriggerOwner(tx, {
                    ...current,
                    serverId: input.serverId,
                });
                if (channel) {
                    throw new TriggerOwnerOutsideChannelError({
                        channel,
                        handle: current.ownerHandle,
                    });
                }
                entered = await deriveProblemOnArm(tx, current, { now, serverId: input.serverId });
            }
        }
    );
    return { entered, trigger } satisfies { entered: TriggerProblemEntered[]; trigger: Trigger };
}

export async function updateTriggerRow(
    db: HausDatabase,
    input: {
        instruction?: string | null;
        origin: string;
        serverId: string;
        title?: string;
        triggerId: string;
    },
    authorize: TriggerAuthorization,
    clock: TriggerClock
) {
    return await writeTrigger(
        db,
        input,
        authorize,
        () => ({
            ...(input.title === undefined ? {} : { title: input.title.trim() }),
            ...(input.instruction === undefined
                ? {}
                : { instruction: input.instruction?.trim() || null }),
        }),
        clock
    );
}

export async function rotateTriggerSecretRow(
    db: HausDatabase,
    input: { origin: string; serverId: string; triggerId: string },
    authorize: TriggerAuthorization,
    clock: TriggerClock
) {
    const secret = mintTriggerSecret();
    const trigger = await writeTrigger(
        db,
        input,
        authorize,
        (current) => {
            requireWebhookTrigger(current);
            return { secretHash: hashTriggerSecret(secret) };
        },
        clock
    );
    return { secret, trigger: requireWebhookTrigger(trigger) } satisfies {
        secret: string;
        trigger: WebhookTrigger;
    };
}

export async function deleteTriggerRow(
    db: HausDatabase,
    input: { serverId: string; triggerId: string },
    authorize: TriggerAuthorization,
    clock: TriggerClock
) {
    const now = clock.now();
    await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await authorize(tx);
        const [current] = await tx
            .select()
            .from(triggersTable)
            .where(
                and(
                    eq(triggersTable.serverId, input.serverId),
                    eq(triggersTable.id, input.triggerId),
                    isNull(triggersTable.deletedAt)
                )
            )
            .for('update');
        if (!current) {
            throw new TriggerNotFoundError();
        }
        const fires = await tx
            .select({ id: triggerFiresTable.id })
            .from(triggerFiresTable)
            .where(
                and(
                    eq(triggerFiresTable.serverId, input.serverId),
                    eq(triggerFiresTable.triggerId, input.triggerId)
                )
            );
        await retireQueuedItemsByDedupeKeys(tx, {
            dedupeKeys: fires.map((fire) => fire.id),
            serverId: input.serverId,
        });
        const deleted = await tx
            .update(triggersTable)
            .set({
                deletedAt: now,
                disabledAt: current.disabledAt ?? now,
                status: 'disabled',
                updatedAt: now,
                version: current.version + 1,
            })
            .where(
                and(
                    eq(triggersTable.serverId, input.serverId),
                    eq(triggersTable.id, input.triggerId),
                    isNull(triggersTable.deletedAt)
                )
            )
            .returning({ id: triggersTable.id });
        if (deleted.length === 0) {
            throw new TriggerNotFoundError();
        }
    });
}

async function writeTrigger(
    db: HausDatabase,
    input: { origin: string; serverId: string; triggerId: string },
    authorize: TriggerAuthorization,
    patch: (current: Trigger, now: Date) => Partial<typeof triggersTable.$inferInsert> | null,
    clock: TriggerClock,
    afterWrite?: (tx: Transaction, current: Trigger, now: Date) => Promise<void>
) {
    const now = clock.now();
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await authorize(tx);
        const current = await readTrigger(tx, input);
        const columns = patch(current, now);
        if (!columns) {
            return current;
        }
        await tx
            .update(triggersTable)
            .set({ ...columns, updatedAt: now, version: current.version + 1 })
            .where(
                and(
                    eq(triggersTable.serverId, input.serverId),
                    eq(triggersTable.id, input.triggerId)
                )
            );
        await afterWrite?.(tx, current, now);
        return await readTrigger(tx, input);
    });
}
