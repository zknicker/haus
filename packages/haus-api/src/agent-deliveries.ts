import * as z from 'zod';
import { agentDetailInputSchema } from './agent.ts';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';

/**
 * Inbox sources with no Chat: the sub-agent wake, a Drive push's conflicts (ADR 0054), and,
 * from ADR 0062, a background process's exit, an Issue assigned to the agent, a change on
 * an Issue it is derived for, and a crew Task's finished turn, for its Captain; and from ADR 0065,
 * a memory tidy; and a turn a runner restart or update cut, for the turn that continues it. Each
 * leads its own chatless run, and the Server schema's chat checks name exactly these sources.
 */
export const chatlessInboxSources = [
    'subagent',
    'drive_conflict',
    'process_exit',
    'issue_assignment',
    'issue_event',
    'crew_finish',
    'memory_tidy',
    'turn_cut',
] as const;

/** The chatless sources that coalesce: every queued item of one kind rides one run. */
export const batchedChatlessInboxSources = [
    'issue_assignment',
    'issue_event',
    'crew_finish',
] as const;

export function isBatchedChatlessInboxSource(source: string) {
    return (batchedChatlessInboxSources as readonly string[]).includes(source);
}

export function isChatlessInboxSource(source: string) {
    return (chatlessInboxSources as readonly string[]).includes(source);
}

/**
 * One durable delivery of one unit of work to one Agent. `seen` rows are
 * retained after settlement with the `turnId` that consumed them, so an
 * observer can tell "the Agent never received it" from "the Agent received it
 * and said nothing".
 */
export const agentDeliveryRecordSchema = z
    .object({
        acceptedAt: timestampSchema.nullable(),
        agentId: idSchema,
        /** Null only for a chatless source (`chatlessInboxSources`). */
        chatId: idSchema.nullable(),
        createdAt: timestampSchema,
        /** Null for typed work that carries no Chat message. */
        messageId: z.string().trim().min(1).max(128).nullable(),
        source: z.string().trim().min(1).max(64),
        seenAt: timestampSchema.nullable(),
        servedAt: timestampSchema.nullable(),
        state: z.enum(['queued', 'accepted', 'served', 'seen']),
        turnId: z.string().trim().min(1).max(128).nullable(),
        workId: idSchema,
    })
    .strict()
    .refine((record) => (record.chatId === null) === isChatlessInboxSource(record.source), {
        message: 'Only a chatless inbox source has no Chat.',
        path: ['chatId'],
    });

export type AgentDeliveryRecord = z.infer<typeof agentDeliveryRecordSchema>;

export const agentDeliveriesInputSchema = agentDetailInputSchema.extend({
    limit: z.number().int().min(1).max(100).default(50),
});

export type AgentDeliveriesInput = z.infer<typeof agentDeliveriesInputSchema>;

export const agentDeliveriesSchema = z.array(agentDeliveryRecordSchema);
