import type { TranscriptActor, TranscriptMessageRow } from '../chats/transcript-contract.ts';
import type { ChatDecisionState } from './decision-chat-card.tsx';

export const decisionMessageId = 'msg-decision';

const today = new Date();
const at = (hour: number, minute: number) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate(), hour, minute).toISOString();

export function chatSceneRows({
    blippyAvatar,
    blippyId,
    state,
}: {
    blippyAvatar: string | null;
    blippyId: string;
    state: ChatDecisionState;
}) {
    const blippy: TranscriptActor = { id: blippyId, kind: 'agent' };
    const zach: TranscriptActor = { id: 'zach', kind: 'participant' };
    const ada: TranscriptActor = { id: 'ada', kind: 'participant' };
    const decisionReference = {
        author: {
            agentId: blippyId,
            kind: 'agent' as const,
            profile: {
                avatarUrl: blippyAvatar,
                deleted: false,
                description: null,
                displayName: 'Blippy',
            },
        },
        content: 'Decision · Join Etsy Cyber Specials before midnight?',
        createdAt: at(10, 2),
        id: decisionMessageId,
        sequence: 2,
    };
    const decisionReply = {
        parent: decisionReference,
        parentMessageId: decisionMessageId,
        root: decisionReference,
        rootMessageId: decisionMessageId,
    };
    const rows = [
        row(
            'msg-ada',
            ada,
            'Ada',
            'user',
            at(9, 58),
            'Etsy emailed about Cyber Specials. Is anyone looking at it?'
        ),
        row(
            decisionMessageId,
            blippy,
            'Blippy',
            'agent',
            at(10, 2),
            'I looked into it. Your best sellers qualify and the deadline is tonight, so this one is your call, Zach.'
        ),
    ];
    switch (state.kind) {
        case 'answered':
            return [
                ...rows,
                row(
                    'msg-answer',
                    zach,
                    'Zach',
                    'user',
                    at(10, 6),
                    `Answered: **${state.answer}**`,
                    decisionReply
                ),
                row(
                    'msg-after',
                    blippy,
                    'Blippy',
                    'agent',
                    at(10, 6),
                    "On it. I'll enroll your five best sellers in Cyber Specials and post the shop announcement before the 11:59 PM deadline. I won't change any prices."
                ),
            ];
        case 'skipped':
            return [
                ...rows,
                row(
                    'msg-skip',
                    zach,
                    'Zach',
                    'user',
                    at(10, 6),
                    `Skipped: **${state.reason}**`,
                    decisionReply
                ),
                row(
                    'msg-after',
                    blippy,
                    'Blippy',
                    'agent',
                    at(10, 7),
                    "Got it. I'll check with Tiny on the ad budget first and only come back if it still needs your call."
                ),
            ];
        case 'withdrawn':
            return [
                ...rows,
                row(
                    'msg-withdraw',
                    blippy,
                    'Blippy',
                    'agent',
                    at(10, 20),
                    "Withdrawing that decision: Etsy extended the deadline to Friday. I'll ask again Thursday with final numbers."
                ),
            ];
        default:
            return rows;
    }
}

function row(
    id: string,
    actor: TranscriptActor,
    sender: string,
    senderType: 'agent' | 'user',
    timestamp: string,
    content: string,
    reply: TranscriptMessageRow['message']['reply'] = null
) {
    return {
        actor,
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            content,
            hausAgentId: actor?.kind === 'agent' ? actor.id : null,
            id,
            reply,
            sender,
            senderType,
            sourceSessionKey: `fixture:${id}`,
            timestamp,
        },
    } satisfies TranscriptMessageRow;
}
