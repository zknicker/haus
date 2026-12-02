import * as z from 'zod';
import { idSchema } from './chat-contract-primitives.ts';
import { issueCodeSchema, issueTitleSchema } from './issue.ts';

/** How much of a waking message a trigger quotes: enough for any one-line title. */
export const AGENT_TURN_TRIGGER_PREVIEW_MAX_LENGTH = 1000;

/**
 * The waking message as its title source: the head of its raw Markdown
 * (collapsing it to one line is the reader's job, as with `chatLastMessage`)
 * and how many attachments it carries. Null when the message no longer exists.
 */
export const agentTurnTriggerPreviewSchema = z
    .object({
        attachmentCount: z.number().int().nonnegative(),
        content: z.string().max(AGENT_TURN_TRIGGER_PREVIEW_MAX_LENGTH),
    })
    .strict();

export type AgentTurnTriggerPreview = z.infer<typeof agentTurnTriggerPreviewSchema>;

/**
 * What woke an Agent turn: the inbox item the Server chose when it dispatched the
 * run. A message or claim trigger quotes its message (`preview`), so a turn row is
 * titled in the same read that lists it. The Server reads that quote only for a
 * Chat the reader can see; any other trigger is `private` and carries nothing.
 *
 * - `message`: a Chat message from a human or another Agent.
 * - `claim`: a claim assignment; `messageId` is the claim's message.
 * - `reminder`, `trigger`, `pull_request`: typed work anchored to a Chat with no message
 *   of its own.
 * - `onboarding`: a past turn of the retired Server onboarding flow; nothing writes
 *   one anymore, but its history still reads.
 * - `greeting`: a new Agent's one-time wake to introduce itself in `#all`, when it led
 *   the run alone.
 * - `subagent`: background work the Agent started finished or stopped; no Chat.
 * - `issue`: an Issue assigned to the agent (`issue_assignment`) or changed under it
 *   (`issue_event`); no Chat. Issues are visible to every member, so it carries the Issue's
 *   code and title for the row title. Items of one kind coalesce into one run: this is the
 *   one that led it, and `more` counts the others.
 * - `memory_tidy`: the Agent tidied its own memory in a throwaway session (ADR 0065); no Chat.
 *   `summary` is the pass's one-line account of what changed, null until it settles.
 * - `private`: the turn has a recorded trigger in a Chat the reader cannot see.
 */
export const agentTurnTriggerSchema = z.discriminatedUnion('kind', [
    z
        .object({
            author: z.enum(['agent', 'human']),
            chatId: idSchema,
            kind: z.literal('message'),
            messageId: idSchema,
            preview: agentTurnTriggerPreviewSchema.nullable(),
        })
        .strict(),
    z
        .object({
            chatId: idSchema,
            kind: z.literal('claim'),
            messageId: idSchema,
            preview: agentTurnTriggerPreviewSchema.nullable(),
        })
        .strict(),
    z.object({ chatId: idSchema, kind: z.literal('reminder') }).strict(),
    z.object({ chatId: idSchema, kind: z.literal('trigger') }).strict(),
    z.object({ chatId: idSchema, kind: z.literal('pull_request') }).strict(),
    z.object({ chatId: idSchema, kind: z.literal('onboarding') }).strict(),
    z.object({ chatId: idSchema, kind: z.literal('greeting') }).strict(),
    z.object({ kind: z.literal('subagent') }).strict(),
    z
        .object({
            code: issueCodeSchema,
            issueId: idSchema,
            kind: z.literal('issue'),
            more: z.number().int().positive().optional(),
            title: issueTitleSchema,
        })
        .strict(),
    z.object({ kind: z.literal('memory_tidy'), summary: z.string().max(2000).nullable() }).strict(),
    z.object({ kind: z.literal('private') }).strict(),
]);

export type AgentTurnTrigger = z.infer<typeof agentTurnTriggerSchema>;

/** One run's trigger beside an Activity History page, keyed by the page's run ids. */
export const agentRunTriggerEntrySchema = z
    .object({ runId: idSchema, trigger: agentTurnTriggerSchema.nullable() })
    .strict();

export type AgentRunTriggerEntry = z.infer<typeof agentRunTriggerEntrySchema>;
