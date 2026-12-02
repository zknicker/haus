import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';
import { chatMessageReplyReferenceSchema } from './chat-message-context.ts';
import {
    agentDecisionCreateInputSchema,
    agentDecisionCreateReceiptSchema,
    decisionAnswerInputSchema,
    decisionChangedEventSchema,
    decisionSchema,
    openDecisionSchema,
} from './decision.ts';
import { messageBodySchema } from './message-body.ts';

const document = parse(
    readFileSync(fileURLToPath(new URL('../openapi.yaml', import.meta.url)), 'utf8')
) as { components?: Record<string, unknown> };
const ajv = new Ajv2020({ allowUnionTypes: true, strictSchema: false });
const validate = (schema: string, payload: unknown) =>
    ajv.compile({ $ref: `#/components/schemas/${schema}`, components: document.components })(
        payload
    );

const open = {
    addresseeUserId: 'usr_ada',
    askerAgentId: 'agt_orbit',
    chatId: 'cht_shop',
    createdAt: '2026-12-01T12:00:00.000Z',
    dueAt: null,
    evidence: 'ROAS fell to 1.4 after the price change.',
    id: 'dcs_1234567890abcdef',
    messageId: 'msg_1234567890abcdef',
    options: ['Roll back the price', 'Hold for a week'],
    question: 'Roll back the hoodie price?',
    recommendedIndex: 0,
    status: 'open' as const,
};
const closedAt = '2026-12-01T13:00:00.000Z';

describe('Decision contract', () => {
    it('carries exactly the facts each status has', () => {
        expect(decisionSchema.parse(open)).toEqual(open);
        const answered = {
            ...open,
            answerMessageId: 'msg_answer',
            answerOptionIndex: null,
            closedAt,
            status: 'answered' as const,
        };
        expect(decisionSchema.parse(answered)).toEqual(answered);
        expect(() => decisionSchema.parse({ ...answered, answerMessageId: undefined })).toThrow();
        expect(() => decisionSchema.parse({ ...open, closedAt })).toThrow();
        expect(() =>
            decisionSchema.parse({ ...open, closedAt, status: 'withdrawn' })
        ).not.toThrow();
        expect(() => decisionSchema.parse({ ...open, closedAt, status: 'closed' })).toThrow();
        expect(() =>
            decisionSchema.parse({
                ...open,
                closeReason: 'source_closed',
                closedAt,
                status: 'closed',
            })
        ).not.toThrow();
        expect(() => decisionSchema.parse({ ...open, status: 'skipped' })).toThrow();
    });

    it('keeps the question, options, and recommendation short and coherent', () => {
        expect(() => decisionSchema.parse({ ...open, recommendedIndex: 2 })).toThrow();
        expect(() => decisionSchema.parse({ ...open, options: ['Only one'] })).toThrow();
        expect(() =>
            decisionSchema.parse({ ...open, options: ['A', 'B', 'C', 'D', 'E'] })
        ).toThrow();
        expect(() => decisionSchema.parse({ ...open, options: ['Same', 'Same'] })).toThrow();
        expect(() => decisionSchema.parse({ ...open, options: ['a'.repeat(41), 'B'] })).toThrow();
        expect(() => decisionSchema.parse({ ...open, options: ['Two\nlines', 'B'] })).toThrow();
        expect(() => decisionSchema.parse({ ...open, question: 'q'.repeat(81) })).toThrow();
        expect(() => decisionSchema.parse({ ...open, evidence: 'e'.repeat(281) })).toThrow();
        expect(() =>
            decisionSchema.parse({
                ...open,
                answerMessageId: 'msg_answer',
                answerOptionIndex: 2,
                closedAt,
                status: 'answered',
            })
        ).toThrow();
    });

    it('projects as decision and decision-reply Message bodies', () => {
        expect(messageBodySchema.parse({ decision: open, kind: 'decision' }).kind).toBe('decision');
        const reply = { decisionId: open.id, optionIndex: 1, outcome: 'answered' };
        expect(messageBodySchema.parse({ kind: 'decision-reply', reply }).kind).toBe(
            'decision-reply'
        );
        expect(() =>
            messageBodySchema.parse({
                kind: 'decision-reply',
                reply: { ...reply, outcome: 'skipped' },
            })
        ).toThrow();
    });

    it('validates the Agent create request and receipt against the OpenAPI document', () => {
        const input = {
            addresseeHandle: 'ada',
            evidence: open.evidence,
            nonce: 'decision-1',
            options: open.options,
            question: open.question,
            recommendedIndex: 1,
            target: '#shop',
        };
        expect(agentDecisionCreateInputSchema.parse(input).attachmentIds).toEqual([]);
        expect(validate('AgentDecisionCreateRequest', input)).toBe(true);
        expect(() =>
            agentDecisionCreateInputSchema.parse({ ...input, recommendedIndex: 2 })
        ).toThrow();
        expect(() =>
            agentDecisionCreateInputSchema.parse({ ...input, attachmentIds: ['att_1', 'att_1'] })
        ).toThrow();
        expect(
            validate('AgentDecisionCreateRequest', { ...input, addresseeHandle: undefined })
        ).toBe(false);
        const receipt = agentDecisionCreateReceiptSchema.parse({
            addresseeHandle: 'ada',
            chatId: open.chatId,
            decision: open,
            idempotent: false,
            messageId: open.messageId,
            sequence: 4,
            target: '#shop',
        });
        expect(validate('AgentDecisionCreateResponse', receipt)).toBe(true);
        const withdrawn = { ...open, closedAt, status: 'withdrawn' };
        expect(
            validate('AgentDecisionWithdrawResponse', { decision: withdrawn, target: '#shop' })
        ).toBe(true);
    });

    it('validates the Agent message view decision field', () => {
        const view = {
            addressee_handle: 'ada',
            answer_option_index: null,
            close_reason: null,
            due_at: null,
            evidence: open.evidence,
            id: open.id,
            options: open.options,
            question: open.question,
            recommended_index: 0,
            status: 'open',
        };
        expect(validate('MessageDecision', view)).toBe(true);
        expect(validate('MessageDecision', { ...view, status: 'skipped' })).toBe(false);
        expect(validate('MessageDecision', { ...view, description: 'extra' })).toBe(false);
    });

    it('quotes a Decision question in the inline-reply reference', () => {
        const reference = {
            author: { agentId: 'agt_orbit', kind: 'agent' as const },
            content: '[@Ada](user://usr_ada) Roll back the hoodie price?',
            createdAt: open.createdAt,
            decision: { question: open.question },
            id: open.messageId,
            sequence: 3,
        };
        expect(chatMessageReplyReferenceSchema.parse(reference)).toEqual(reference);
        const { decision: _decision, ...plain } = reference;
        expect(chatMessageReplyReferenceSchema.parse(plain)).toEqual(plain);
        expect(() =>
            chatMessageReplyReferenceSchema.parse({ ...reference, decision: { question: '' } })
        ).toThrow();
        expect(validate('ChatMessageReplyReference', reference)).toBe(true);
        expect(validate('ChatMessageReplyReference', plain)).toBe(true);
        expect(
            validate('ChatMessageReplyReference', {
                ...reference,
                decision: { question: open.question, status: 'open' },
            })
        ).toBe(false);
    });

    it('answers with one option or free text, never both', () => {
        const base = { decisionId: open.id, nonce: 'answer-1', serverId: 'srv_1' };
        expect(() =>
            decisionAnswerInputSchema.parse({ ...base, answer: { kind: 'option', optionIndex: 1 } })
        ).not.toThrow();
        expect(() =>
            decisionAnswerInputSchema.parse({ ...base, answer: { kind: 'text', text: 'Ask Tiny' } })
        ).not.toThrow();
        expect(() =>
            decisionAnswerInputSchema.parse({
                ...base,
                answer: { kind: 'text', optionIndex: 1, text: 'Both' },
            })
        ).toThrow();
        expect(() =>
            decisionAnswerInputSchema.parse({ ...base, answer: { kind: 'text', text: '  ' } })
        ).toThrow();
    });

    it('names the source a Task Decision came from', () => {
        const source = {
            chatId: 'cht_task',
            kind: 'task',
            name: 'Reprice',
            taskShortId: 'k3mq7xta',
        };
        expect(() => openDecisionSchema.shape.source.parse(source)).not.toThrow();
        expect(() =>
            openDecisionSchema.shape.source.parse({ ...source, taskShortId: undefined })
        ).toThrow();
        expect(() =>
            decisionChangedEventSchema.parse({
                addresseeUserId: 'usr_ada',
                change: 'closed',
                chatId: open.chatId,
                decisionId: open.id,
                messageId: open.messageId,
                serverId: 'srv_1',
            })
        ).not.toThrow();
    });
});
