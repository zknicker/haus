import { and, asc, eq, sql } from 'drizzle-orm';
import { requireChatWritable } from '../chats/chat-access.ts';
import { requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    agentsTable,
    chatsTable,
    reminderCommandsTable,
    remindersTable,
} from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { recordTaskReminderLinks } from '../tasks/task-reference-links.ts';
import { parseReminderRepeat } from './cadence.ts';
import { lockReminderCommand, parseReminderCommandResult } from './mutations.ts';
import { prepareReminderEvents } from './reminder-events.ts';
import {
    agentCanAccessAnchor,
    matchesEarlierScheduleFingerprint,
    type Reminder,
    type ReminderClock,
    ReminderCommandConflictError,
    ReminderScheduleExpiredError,
    readReminder,
    requireActiveAgent,
    requireAgentAnchor,
    type ScheduleReminderInput,
    toReminder,
    validateScheduleInput,
    validReminderDescription,
    validReminderTitle,
} from './reminder-model.ts';
import { resolveScheduleTiming } from './schedule-timing.ts';

export { cancelReminder, ReminderVersionConflictError } from './mutations.ts';
export type { Reminder, ReminderClock, ScheduleReminderInput } from './reminder-model.ts';
export { ReminderCommandConflictError } from './reminder-model.ts';
export {
    listReminderAgentAttention,
    listReminderFires,
    readOwnedReminder,
} from './reminder-queries.ts';
export { snoozeReminder, updateReminder } from './reschedule.ts';
export { tickReminders } from './scheduler.ts';

export interface AuthorReminder extends Reminder {
    anchorAccessible: boolean;
}

export async function scheduleReminder(
    db: HausDatabase,
    agentId: string,
    input: ScheduleReminderInput,
    clock: ReminderClock
) {
    const now = clock.now();
    const title = input.title.trim();
    const description = input.description == null ? null : input.description.trim();
    const repeat = input.repeat ? parseReminderRepeat(input.repeat) : null;
    const { fingerprint, legacyFingerprint, preWakeRulesFingerprint } = scheduleFingerprints(
        input,
        { description, repeatSpec: repeat?.spec ?? input.repeat ?? null, title }
    );

    const result = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const agent = await requireActiveAgent(tx, input.serverId, agentId);
        await requireAgentAnchor(tx, {
            agentId,
            anchorChatId: input.anchorChatId,
            anchorMessageId: input.anchorMessageId,
            serverId: input.serverId,
        });
        await lockReminderCommand(tx, input.serverId, 'agent', agentId, input.commandId);
        const [existingCommand] = await tx
            .select({
                fingerprint: reminderCommandsTable.requestFingerprint,
                resultSnapshot: reminderCommandsTable.resultSnapshot,
            })
            .from(reminderCommandsTable)
            .where(
                and(
                    eq(reminderCommandsTable.serverId, input.serverId),
                    eq(reminderCommandsTable.actorKind, 'agent'),
                    eq(reminderCommandsTable.actorId, agentId),
                    eq(reminderCommandsTable.commandId, input.commandId)
                )
            )
            .limit(1);
        if (existingCommand) {
            const replaysAnEarlierContract = matchesEarlierScheduleFingerprint(
                existingCommand.fingerprint,
                input,
                { description, legacyFingerprint, preWakeRulesFingerprint }
            );
            if (existingCommand.fingerprint !== fingerprint && !replaysAnEarlierContract) {
                throw new ReminderCommandConflictError();
            }
            return {
                events: [],
                idempotent: true,
                reminder: await readReminder(
                    tx,
                    input.serverId,
                    parseReminderCommandResult(existingCommand.resultSnapshot).id
                ),
            };
        }
        validReminderTitle(title);
        if (description !== null) {
            validReminderDescription(description);
        }
        validateScheduleInput(input, { repeat });
        const { fireAt, timezone } = resolveScheduleTiming(input, repeat, {
            homeTimezone: agent.homeTimezone,
            now,
        });
        const { anchorChatId: chatId, serverId } = input;
        await requireChatWritable(tx, { chatId, serverId });
        await requireAgentPostsInLane(tx, { agentId, chatId, serverId });
        if (fireAt.getTime() <= now.getTime()) {
            throw new ReminderScheduleExpiredError();
        }

        await tx.execute(sql`
            select id from chats
            where server_id = ${input.serverId} and id = ${input.anchorChatId}
            for update
        `);
        const reminderId = createOpaqueId('rem');
        const [reminder] = await tx
            .insert(remindersTable)
            .values({
                anchorChatId: input.anchorChatId,
                anchorMessageId: input.anchorMessageId,
                createdAt: now,
                description,
                failAfter: input.failAfter ?? null,
                fireAt,
                id: reminderId,
                ownerAgentId: agentId,
                repeat: repeat?.spec ?? input.repeat ?? null,
                script: input.script ?? null,
                serverId: input.serverId,
                status: 'scheduled',
                timezone,
                title,
                updatedAt: now,
                wakeOnChange: input.wakeOnChange ?? false,
            })
            .returning();
        const [anchorChat] = await tx
            .select({ sequence: chatsTable.lastMessageSequence })
            .from(chatsTable)
            .where(
                and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.anchorChatId))
            )
            .for('update');
        if (!(reminder && anchorChat)) {
            throw new Error('Failed to schedule the reminder.');
        }
        await recordTaskReminderLinks(tx, {
            description: reminder.description,
            reminderId: reminder.id,
            serverId: input.serverId,
        });
        const scheduledReminder = toReminder(reminder, agent.handle);

        await tx.insert(reminderCommandsTable).values({
            action: 'schedule',
            actorId: agentId,
            actorKind: 'agent',
            appliedVersion: reminder.version,
            commandId: input.commandId,
            createdAt: now,
            id: createOpaqueId('rcm'),
            reminderId,
            requestFingerprint: fingerprint,
            resultSnapshot: scheduledReminder,
            serverId: input.serverId,
        });

        return {
            events: await prepareReminderEvents(tx, {
                action: 'scheduled',
                ownerAgentId: agentId,
                reminderId,
                serverId: input.serverId,
            }),
            idempotent: false,
            reminder: scheduledReminder,
        };
    });

    for (const event of result.events) {
        publishRealtime(event);
    }
    return { idempotent: result.idempotent, reminder: result.reminder };
}

function scheduleFingerprints(
    input: ScheduleReminderInput,
    normalized: { description: string | null; repeatSpec: string | null; title: string }
) {
    const { description, repeatSpec: repeat, title } = normalized;
    const anchor = { anchorChatId: input.anchorChatId, anchorMessageId: input.anchorMessageId };
    const fireAt = input.fireAt?.toISOString() ?? null;
    const script = input.script ?? null;
    return {
        fingerprint: JSON.stringify(
            withTimezone(
                {
                    ...anchor,
                    description,
                    failAfter: input.failAfter ?? null,
                    fireAt,
                    repeat,
                    script,
                    title,
                    wakeOnChange: input.wakeOnChange ?? false,
                },
                input.timezone
            )
        ),
        legacyFingerprint: JSON.stringify({ ...anchor, fireAt, repeat, script, title }),
        preWakeRulesFingerprint: JSON.stringify(
            withTimezone({ ...anchor, description, fireAt, repeat, script, title }, input.timezone)
        ),
    };
}

function withTimezone<Fields extends object>(fields: Fields, timezone: string | undefined) {
    return timezone === undefined ? fields : { ...fields, timezone };
}

export async function listReminders(
    db: HausDatabase,
    input: {
        actor: { agentId: string; kind: 'agent' };
        serverId: string;
    }
) {
    await requireActiveAgent(db, input.serverId, input.actor.agentId);
    const rows = await db
        .select({ agent: agentsTable, reminder: remindersTable })
        .from(remindersTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, remindersTable.serverId),
                eq(agentsTable.id, remindersTable.ownerAgentId)
            )
        )
        .where(
            and(
                eq(remindersTable.serverId, input.serverId),
                eq(remindersTable.ownerAgentId, input.actor.agentId)
            )
        )
        .orderBy(asc(remindersTable.fireAt), asc(remindersTable.id));
    const listed: AuthorReminder[] = [];
    for (const { agent, reminder } of rows) {
        const anchorAccessible = await agentCanAccessAnchor(db, {
            agentId: input.actor.agentId,
            anchorChatId: reminder.anchorChatId,
            anchorMessageId: reminder.anchorMessageId,
            serverId: input.serverId,
        });
        if (!(anchorAccessible || reminder.status === 'scheduled')) {
            continue;
        }
        listed.push({
            ...toReminder(reminder, agent.handle),
            anchorAccessible,
        });
    }
    return listed;
}
