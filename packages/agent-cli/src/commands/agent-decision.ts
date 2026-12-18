import {
    decisionEvidenceMaxLength,
    decisionMediaMaxCount,
    decisionOptionMaxLength,
    decisionOptionsMaxCount,
    decisionOptionsMinCount,
    decisionQuestionMaxLength,
    participantHandleSchema,
} from '@haus/api';
import * as z from 'zod';
import {
    agentDecisionAskReceiptSchema,
    agentDecisionWithdrawReceiptSchema,
} from '../agent-api-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';
import { assertAgentTarget, requiredValue, valuesFor } from './agent-command-utils.ts';
import { defaultMessageDeps, type MessageDeps } from './agent-message-deps.ts';

const ASK_RECIPE = `haus decision ask --target "#shop" --to @ada --question "Launch the spring drop Friday or Monday?" \\
  --option "Friday" --option "Monday" --recommend 2 <<'HAUSMSG'
Friday ships without the reshot photos; Monday ships with every listing photographed.
HAUSMSG`;

type DecisionDeps = Omit<MessageDeps, 'compositionId'>;

export const DECISION_SUBCOMMANDS: SubCommand[] = [
    {
        examples: [ASK_RECIPE],
        flags: [
            {
                description: 'Channel, your own Captain chat, or Task target',
                name: '--target',
                valueName: '<target>',
            },
            {
                description:
                    'Link your assigned Issue and schedule a review in 24 hours for a pilot Captain or its crew',
                name: '--issue',
                valueName: '<code>',
            },
            {
                description: 'Review the Issue at this future ISO time instead',
                name: '--until',
                valueName: '<time>',
            },
            { description: 'The one person who decides', name: '--to', valueName: '@<handle>' },
            {
                description: `The choice, one line of at most ${decisionQuestionMaxLength} characters`,
                name: '--question',
                valueName: '<text>',
            },
            {
                description: `A one-line answer of at most ${decisionOptionMaxLength} characters; give ${decisionOptionsMinCount} to ${decisionOptionsMaxCount}`,
                name: '--option',
                valueName: '<text>',
            },
            {
                description: 'The option you recommend, counting from 1',
                name: '--recommend',
                valueName: '<n>',
            },
            {
                description: `An uploaded image shown on the card (repeatable, at most ${decisionMediaMaxCount})`,
                name: '--attachment-id',
                valueName: '<id>',
            },
            {
                description: 'When you need the answer, as an ISO time; a label only',
                name: '--due',
                valueName: '<time>',
            },
            {
                description: 'Post it as an inline reply to this message',
                name: '--reply-to',
                valueName: '<messageId>',
            },
        ],
        name: 'ask',
        notes: [
            `The evidence comes from stdin: at most ${decisionEvidenceMaxLength} characters the person reads before choosing.`,
        ],
        positionals: [],
        run: (args) => runDecisionAsk(args, defaultMessageDeps()),
        summary: 'Ask one person to choose between options; the evidence comes from stdin',
        usage: 'haus decision ask --target <t> --to @<handle> --question <text> --option <text> --option <text> [--option <text>]... --recommend <n> [--attachment-id <id>]... [--issue <code> [--until <time>]] [--due <time>] [--reply-to <messageId>]',
    },
    {
        examples: ['haus decision withdraw 1a2b3c4d'],
        flags: [],
        name: 'withdraw',
        positionals: ['<messageId>'],
        run: (args) => runDecisionWithdraw(args, defaultMessageDeps()),
        summary: 'Withdraw a Decision you asked that is still open',
        usage: 'haus decision withdraw <messageId>',
    },
];

export async function runDecisionAsk(args: ParsedArgs, deps: DecisionDeps) {
    const target = requiredValue(args, '--target');
    assertAgentTarget(target);
    const addresseeHandle = readHandle(requiredValue(args, '--to'));
    const question = readQuestion(requiredValue(args, '--question'));
    const options = readOptions(valuesFor(args, '--option'));
    const recommendedIndex = readRecommend(requiredValue(args, '--recommend'), options.length);
    const attachmentIds = readAttachmentIds(valuesFor(args, '--attachment-id'));
    const issueCode =
        args.values['--issue'] === undefined
            ? undefined
            : requiredValue(args, '--issue').toUpperCase();
    const nextCheckAt = args.values['--until'];
    if (
        nextCheckAt !== undefined &&
        (!issueCode ||
            !z.iso.datetime({ offset: true }).safeParse(nextCheckAt).success ||
            Date.parse(nextCheckAt) <= Date.now())
    ) {
        throw new AgentCliError('INVALID_ARG', '--until needs --issue and a future ISO time.');
    }
    const dueAt =
        args.values['--due'] === undefined ? undefined : readDue(requiredValue(args, '--due'));
    const replyToMessageId =
        args.values['--reply-to'] === undefined ? undefined : requiredValue(args, '--reply-to');
    const evidence = readEvidence(deps.stdinIsTty ? '' : await deps.readStdin());

    const receipt = await deps.client.request(
        '/api/agent/decisions',
        agentDecisionAskReceiptSchema,
        {
            body: {
                addresseeHandle,
                attachmentIds,
                ...(dueAt ? { dueAt } : {}),
                evidence,
                ...(issueCode ? { issueCode } : {}),
                ...(nextCheckAt ? { nextCheckAt } : {}),
                nonce: deps.mintNonce(),
                options,
                question,
                recommendedIndex,
                ...(replyToMessageId ? { replyToMessageId } : {}),
                target,
            },
            method: 'POST',
        }
    );

    const person = `@${receipt.addresseeHandle}`;
    deps.write(
        [
            `Decision ${receipt.idempotent ? 'already sent' : 'sent'} to ${receipt.target} for ${person}. Message ID: ${receipt.messageId}`,
            `Decision ID: ${receipt.decision.id}`,
            ...(issueCode && !receipt.idempotent
                ? [
                      `${issueCode} is waiting for this answer. Review ${nextCheckAt ?? 'in 24 hours'}.`,
                  ]
                : []),
            `${person} is notified, and it stays in their Inbox until they answer. Their answer arrives as an inline reply to this message.`,
            '',
        ].join('\n')
    );
    return 0;
}

export async function runDecisionWithdraw(args: ParsedArgs, deps: DecisionDeps) {
    const messageId = args.positionals[0]?.trim();
    if (!messageId) {
        throw new AgentCliError('INVALID_ARG', 'The Decision message ID is required.', {
            nextAction:
                'Use the Message ID haus decision ask printed: haus decision withdraw <messageId>.',
        });
    }
    const receipt = await deps.client.request(
        '/api/agent/decisions/withdraw',
        agentDecisionWithdrawReceiptSchema,
        { body: { messageId }, method: 'POST' }
    );
    deps.write(
        `Decision withdrawn in ${receipt.target}. It left the person's Inbox, and its card now shows it withdrawn; nothing was posted.\n`
    );
    return 0;
}

function readHandle(raw: string) {
    const parsed = participantHandleSchema.safeParse(raw.startsWith('@') ? raw.slice(1) : raw);
    if (!parsed.success) {
        throw new AgentCliError('INVALID_ARG', `Invalid handle "${raw}".`, {
            nextAction: 'Use --to @handle. Run haus server info --humans to list handles.',
        });
    }
    return parsed.data;
}

function readQuestion(question: string) {
    if (/[\r\n]/u.test(question) || question.length > decisionQuestionMaxLength) {
        throw new AgentCliError(
            'INVALID_ARG',
            `--question is one line of at most ${decisionQuestionMaxLength} characters; this one is ${question.length}.`,
            {
                nextAction:
                    'Ask the choice itself in a short line; the evidence on stdin carries the detail.',
            }
        );
    }
    return question;
}

function readOptions(raw: string[]) {
    const options = raw.map((option) => option.trim());
    if (options.length < decisionOptionsMinCount || options.length > decisionOptionsMaxCount) {
        throw new AgentCliError(
            'INVALID_ARG',
            `A Decision takes ${decisionOptionsMinCount} to ${decisionOptionsMaxCount} --option values; got ${options.length}.`,
            { nextAction: ASK_RECIPE }
        );
    }
    const invalid = options.find(
        (option) =>
            option.length === 0 || option.length > decisionOptionMaxLength || /[\r\n]/u.test(option)
    );
    if (invalid !== undefined) {
        throw new AgentCliError(
            'INVALID_ARG',
            `Each --option is one line of 1 to ${decisionOptionMaxLength} characters; "${invalid}" is ${invalid.length}.`,
            {
                nextAction:
                    'An option is a short answer the person picks. Put the reasoning in the evidence.',
            }
        );
    }
    if (new Set(options).size !== options.length) {
        throw new AgentCliError('INVALID_ARG', 'Each --option must be distinct.');
    }
    return options;
}

function readRecommend(raw: string, optionCount: number) {
    const position = Number(raw);
    if (!(Number.isSafeInteger(position) && position >= 1 && position <= optionCount)) {
        throw new AgentCliError(
            'INVALID_ARG',
            `--recommend is the number of an option, 1 to ${optionCount}; got "${raw}".`,
            {
                nextAction: `Pass --recommend 1 for the first --option, up to --recommend ${optionCount}.`,
            }
        );
    }
    return position - 1;
}

function readAttachmentIds(raw: string[]) {
    const ids = raw.map((id) => id.trim()).filter(Boolean);
    if (ids.length > decisionMediaMaxCount || new Set(ids).size !== ids.length) {
        throw new AgentCliError(
            'INVALID_ARG',
            `A Decision shows at most ${decisionMediaMaxCount} distinct images; ${ids.length} --attachment-id values were given.`,
            { nextAction: 'Upload with haus attachment upload and pass each id once.' }
        );
    }
    return ids;
}

function readDue(raw: string) {
    if (!z.iso.datetime({ offset: true }).safeParse(raw).success) {
        throw new AgentCliError('INVALID_ARG', `--due "${raw}" is not an ISO time.`, {
            nextAction: 'Use an ISO 8601 time with a zone, such as 2026-12-04T17:00:00Z.',
        });
    }
    return raw;
}

function readEvidence(stdin: string) {
    const evidence = stdin.trim();
    if (!evidence || evidence.length > decisionEvidenceMaxLength) {
        throw new AgentCliError(
            evidence ? 'INVALID_ARG' : 'MISSING_CONTENT',
            `The evidence on stdin is 1 to ${decisionEvidenceMaxLength} characters; this is ${evidence.length}.`,
            { nextAction: ASK_RECIPE }
        );
    }
    return evidence;
}
