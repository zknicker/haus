import { agentSendResponseSchema } from '../agent-api-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import { renderSendResponse } from '../agent-render.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';
import { assertAgentTarget, requiredValue, valuesFor } from './agent-command-utils.ts';
import { defaultMessageDeps, type MessageDeps } from './agent-message-deps.ts';
import {
    fromFlagDescription,
    HEREDOC_RECIPE,
    heredocError,
    optionalCause,
    optionalFrom,
    validateDraftOptions,
} from './agent-message-input.ts';

const INVALID_SEND_REQUEST = 'The message send request was invalid.';

export const messageSendSubcommand: SubCommand = {
    allowExtraPositionals: true,
    examples: [
        HEREDOC_RECIPE,
        'haus message send --target "#general" --reply-to 1a2b3c4d --done <<\'HAUSMSG\'\nThe deploy is green.\nHAUSMSG',
        'haus message send --send-draft --target "#general"',
        'haus message send --target "#general" --cause trf_41c2d8e9 <<\'HAUSMSG\'\nPayment webhook failed twice.\nHAUSMSG',
    ],
    flags: [
        { name: '--target', valueName: '<target>', description: 'Channel, DM, or Task target' },
        {
            name: '--reply-to',
            valueName: '<messageId>',
            description: 'Reply inline in the channel or DM, quoted under the message it answers',
        },
        {
            name: '--attachment-id',
            valueName: '<id>',
            description: 'Attach an uploaded file (repeatable)',
        },
        {
            name: '--cause',
            valueName: '<fireId>',
            description: 'Record the trigger or reminder fire this message answers',
        },
        {
            name: '--from',
            valueName: '<messageId>',
            description: fromFlagDescription,
        },
        {
            name: '--done',
            description:
                'This message answers the request where it arrived: an inline reply in a channel or DM, or a post in the Task it arrived in. People there stop seeing you work. Omit on interim posts',
        },
        { name: '--send-draft', description: 'Send the saved draft unchanged' },
        { name: '--anyway', description: 'Send a repeatedly held draft despite new activity' },
        { name: '--content', description: 'Unsupported; message bodies use stdin' },
    ],
    name: 'send',
    positionals: [],
    run: (args) => runSend(args, defaultMessageDeps()),
    summary: 'Send a message body read only from stdin',
    usage: 'haus message send --target <t> [--reply-to <messageId>] [--attachment-id <id> ...] [--cause <fireId>] [--from <messageId>] [--done] [--send-draft] [--anyway]',
};

export async function runSend(args: ParsedArgs, deps: MessageDeps) {
    if (args.flags['--content']) {
        throw heredocError('CONTENT_FLAG_UNSUPPORTED', '--content is not supported.');
    }
    if (args.positionals.length > 0) {
        throw heredocError(
            'POSITIONAL_CONTENT_UNSUPPORTED',
            'Positional message content is not supported.'
        );
    }
    const target = requiredValue(args, '--target');
    assertAgentTarget(target);
    const sendDraft = Boolean(args.flags['--send-draft']);
    const continueAnyway = Boolean(args.flags['--anyway']);
    const done = Boolean(args.flags['--done']);
    const attachmentIds = valuesFor(args, '--attachment-id');
    const replyToMessageId =
        args.values['--reply-to'] === undefined ? undefined : requiredValue(args, '--reply-to');
    const cause = optionalCause(args);
    const from = optionalFrom(args);
    validateDraftOptions({ attachmentIds, continueAnyway, replyToMessageId, sendDraft });
    const stdin = deps.stdinIsTty ? '' : await deps.readStdin();
    if (sendDraft && stdin.trim()) {
        throw new AgentCliError(
            'SEND_DRAFT_STDIN_UNSUPPORTED',
            '--send-draft does not accept stdin content.'
        );
    }
    if (!(sendDraft || stdin.trim())) {
        throw heredocError('MISSING_CONTENT', 'Message content is required on stdin.');
    }
    const body = {
        ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
        ...(cause ? { cause } : {}),
        ...(from ? { from } : {}),
        ...(replyToMessageId ? { replyToMessageId } : {}),
        ...(deps.compositionId ? { compositionId: deps.compositionId } : {}),
        ...(sendDraft ? {} : { content: stdin }),
        ...(continueAnyway ? { continueAnyway: true } : {}),
        ...(sendDraft ? { sendDraft: true } : {}),
        nonce: deps.mintNonce(),
        target,
    };
    const send = (withDone: boolean) =>
        deps.client.request('/api/agent/messages/send', agentSendResponseSchema, {
            body: withDone ? { ...body, done: true } : body,
            method: 'POST',
        });
    let doneSent = done;
    const response = await send(done).catch((error: unknown) => {
        if (done && isInvalidSendRequest(error)) {
            doneSent = false;
            return send(false);
        }
        throw error;
    });
    deps.write(renderSendResponse(target, response, { done: doneSent, replyToMessageId }));
    return 0;
}

function isInvalidSendRequest(error: unknown) {
    return (
        error instanceof AgentCliError &&
        error.code === 'INVALID_ARG' &&
        error.message === INVALID_SEND_REQUEST
    );
}
