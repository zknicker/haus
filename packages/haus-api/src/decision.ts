import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';
import { chatMessageAuthoredContentMaxLength, chatMessageSchema } from './chat.ts';
import {
    decisionEvidenceSchema,
    decisionMediaMaxCount,
    decisionOptionsSchema,
    decisionQuestionSchema,
    decisionSchema,
} from './decision-shared.ts';
import { issueCodeSchema } from './issue.ts';
import { participantHandleSchema } from './participant-handle.ts';

export * from './decision-shared.ts';

const nonceSchema = z.string().trim().min(1).max(128);

/** `haus decision ask`: the Agent-scoped create request. */
export const agentDecisionCreateInputSchema = z
    .object({
        addresseeHandle: participantHandleSchema,
        attachmentIds: z.array(idSchema).max(decisionMediaMaxCount).default([]),
        dueAt: timestampSchema.optional(),
        evidence: decisionEvidenceSchema,
        issueCode: issueCodeSchema.optional(),
        nextCheckAt: timestampSchema.optional(),
        nonce: nonceSchema,
        options: decisionOptionsSchema,
        question: decisionQuestionSchema,
        recommendedIndex: z.number().int().nonnegative(),
        /** The direct parent of an inline reply; the Server derives its root. */
        replyToMessageId: z.string().trim().min(1).max(200).optional(),
        target: z.string().trim().min(1).max(200),
    })
    .strict()
    .superRefine((input, context) => {
        if (input.nextCheckAt && !input.issueCode) {
            context.addIssue({
                code: 'custom',
                message: 'A review time needs an Issue.',
                path: ['nextCheckAt'],
            });
        }
        if (input.recommendedIndex >= input.options.length) {
            context.addIssue({
                code: 'custom',
                message: 'The recommended option must be one of the options.',
                path: ['recommendedIndex'],
            });
        }
        if (new Set(input.attachmentIds).size !== input.attachmentIds.length) {
            context.addIssue({
                code: 'custom',
                message: 'Attachment ids must be unique.',
                path: ['attachmentIds'],
            });
        }
    });

export type AgentDecisionCreateInput = z.infer<typeof agentDecisionCreateInputSchema>;

export const agentDecisionCreateReceiptSchema = z
    .object({
        addresseeHandle: participantHandleSchema,
        chatId: idSchema,
        decision: decisionSchema,
        idempotent: z.boolean(),
        messageId: idSchema,
        sequence: z.number().int().positive(),
        target: z.string().trim().min(1),
    })
    .strict();

export type AgentDecisionCreateReceipt = z.infer<typeof agentDecisionCreateReceiptSchema>;

/** `haus decision withdraw`: the asker takes back its own open Decision. */
export const agentDecisionWithdrawInputSchema = z
    .object({ messageId: z.string().trim().min(1).max(200) })
    .strict();

export type AgentDecisionWithdrawInput = z.infer<typeof agentDecisionWithdrawInputSchema>;

export const agentDecisionWithdrawReceiptSchema = z
    .object({ decision: decisionSchema, target: z.string().trim().min(1) })
    .strict();

export type AgentDecisionWithdrawReceipt = z.infer<typeof agentDecisionWithdrawReceiptSchema>;

export const decisionListOpenInputSchema = z.object({ serverId: idSchema }).strict();

export type DecisionListOpenInput = z.infer<typeof decisionListOpenInputSchema>;

/** Where an open Decision was asked, as the Inbox names it. */
export const decisionSourceSchema = z.discriminatedUnion('kind', [
    z
        .object({
            chatId: idSchema,
            issueCode: issueCodeSchema.optional(),
            kind: z.literal('channel'),
            name: z.string().min(1),
        })
        .strict(),
    z
        .object({
            chatId: idSchema,
            issueCode: issueCodeSchema.optional(),
            kind: z.literal('captain'),
            name: z.string().min(1),
        })
        .strict(),
    z
        .object({
            chatId: idSchema,
            issueCode: issueCodeSchema.optional(),
            kind: z.literal('task'),
            name: z.string().min(1),
            taskShortId: z.string().min(1),
        })
        .strict(),
]);

export type DecisionSource = z.infer<typeof decisionSourceSchema>;

/** One open Decision addressed to the viewer, with its Message and source. */
export const openDecisionSchema = z
    .object({ decision: decisionSchema, message: chatMessageSchema, source: decisionSourceSchema })
    .strict();

export type OpenDecision = z.infer<typeof openDecisionSchema>;

export const openDecisionListSchema = z.array(openDecisionSchema);

/** An answer is one option or free text, never both. */
export const decisionAnswerSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('option'), optionIndex: z.number().int().nonnegative() }).strict(),
    z
        .object({
            kind: z.literal('text'),
            text: z.string().trim().min(1).max(chatMessageAuthoredContentMaxLength),
        })
        .strict(),
]);

export type DecisionAnswer = z.infer<typeof decisionAnswerSchema>;

export const decisionAnswerInputSchema = z
    .object({
        answer: decisionAnswerSchema,
        decisionId: idSchema,
        nonce: nonceSchema,
        serverId: idSchema,
    })
    .strict();

export type DecisionAnswerInput = z.infer<typeof decisionAnswerInputSchema>;

/** `decision.onChanged`: a Decision opened or closed. The App rereads the card and Inbox. */
export const decisionChangedEventSchema = z
    .object({
        addresseeUserId: idSchema,
        change: z.enum(['opened', 'closed']),
        chatId: idSchema,
        decisionId: idSchema,
        messageId: idSchema,
        serverId: idSchema,
    })
    .strict();

export type DecisionChangedEvent = z.infer<typeof decisionChangedEventSchema>;
