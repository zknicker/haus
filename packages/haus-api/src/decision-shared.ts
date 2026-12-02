import * as z from 'zod';
import { idSchema, timestampSchema } from './chat-contract-primitives.ts';

export const decisionQuestionMaxLength = 80;
export const decisionEvidenceMaxLength = 280;
export const decisionOptionMaxLength = 40;
export const decisionOptionsMinCount = 2;
export const decisionOptionsMaxCount = 4;
export const decisionMediaMaxCount = 4;

export const decisionStatuses = ['open', 'answered', 'withdrawn', 'closed'] as const;
export const decisionStatusSchema = z.enum(decisionStatuses);
export type DecisionStatus = z.infer<typeof decisionStatusSchema>;

/** Why the Server closed a Decision on its own (ADR 0065 rule 5). */
export const decisionCloseReasons = ['addressee_left', 'asker_retired', 'source_closed'] as const;
export const decisionCloseReasonSchema = z.enum(decisionCloseReasons);
export type DecisionCloseReason = z.infer<typeof decisionCloseReasonSchema>;

const oneLine = (value: string) => !/[\r\n]/u.test(value);

export const decisionQuestionSchema = z
    .string()
    .trim()
    .min(1)
    .max(decisionQuestionMaxLength)
    .refine(oneLine, 'A Decision question is one line.');

export const decisionEvidenceSchema = z.string().trim().min(1).max(decisionEvidenceMaxLength);

export const decisionOptionSchema = z
    .string()
    .trim()
    .min(1)
    .max(decisionOptionMaxLength)
    .refine(oneLine, 'A Decision option is a one-line label.');

export const decisionOptionsSchema = z
    .array(decisionOptionSchema)
    .min(decisionOptionsMinCount)
    .max(decisionOptionsMaxCount)
    .refine((options) => new Set(options).size === options.length, {
        message: 'Decision options must be distinct.',
    });

const decisionBaseSchema = z.object({
    addresseeUserId: idSchema,
    askerAgentId: idSchema,
    chatId: idSchema,
    createdAt: timestampSchema,
    dueAt: timestampSchema.nullable(),
    evidence: decisionEvidenceSchema,
    id: idSchema,
    messageId: idSchema,
    options: decisionOptionsSchema,
    question: decisionQuestionSchema,
    recommendedIndex: z.number().int().nonnegative(),
});

/**
 * One question an Agent put to one named person, anchored to its Message.
 * Each status carries exactly the facts that status has; nothing reopens.
 */
export const decisionSchema = z
    .discriminatedUnion('status', [
        decisionBaseSchema.extend({ status: z.literal('open') }).strict(),
        decisionBaseSchema
            .extend({
                answerMessageId: idSchema,
                /** The chosen option; null for a free answer. */
                answerOptionIndex: z.number().int().nonnegative().nullable(),
                closedAt: timestampSchema,
                status: z.literal('answered'),
            })
            .strict(),
        decisionBaseSchema
            .extend({ closedAt: timestampSchema, status: z.literal('withdrawn') })
            .strict(),
        decisionBaseSchema
            .extend({
                closedAt: timestampSchema,
                closeReason: decisionCloseReasonSchema,
                status: z.literal('closed'),
            })
            .strict(),
    ])
    .superRefine((decision, context) => {
        if (decision.recommendedIndex >= decision.options.length) {
            context.addIssue({
                code: 'custom',
                message: 'The recommended option must be one of the options.',
                path: ['recommendedIndex'],
            });
        }
        if (
            decision.status === 'answered' &&
            decision.answerOptionIndex !== null &&
            decision.answerOptionIndex >= decision.options.length
        ) {
            context.addIssue({
                code: 'custom',
                message: 'The answer must be one of the options.',
                path: ['answerOptionIndex'],
            });
        }
    });

export type Decision = z.infer<typeof decisionSchema>;

/** The `decision-reply` body: the addressee's answer, posted as an inline reply. */
export const decisionReplySchema = z
    .object({
        decisionId: idSchema,
        /** The chosen option; null for a free answer, whose text is the Message content. */
        optionIndex: z.number().int().nonnegative().nullable(),
        outcome: z.literal('answered'),
    })
    .strict();

export type DecisionReply = z.infer<typeof decisionReplySchema>;
