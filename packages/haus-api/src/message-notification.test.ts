import { expect, test } from 'bun:test';
import {
    type MessageNotificationFacts,
    messageNotificationCandidates,
    messageNotificationReason,
    type TaskTurnNotificationFacts,
    taskTurnNotificationReason,
} from './message-notification.ts';

const channel: MessageNotificationFacts = {
    authorUserId: null,
    conversationKind: 'channel',
    mentionedUserIds: [],
    replyToAuthorUserId: null,
    taskOriginAuthorUserId: null,
};

test('every DM message notifies its other member, whoever it names', () => {
    const dm = { ...channel, conversationKind: 'dm' } as const;
    expect(messageNotificationReason(dm, 'usr_ada')).toBe('dm');
    expect(messageNotificationReason({ ...dm, mentionedUserIds: ['usr_ada'] }, 'usr_ada')).toBe(
        'dm'
    );
    expect(messageNotificationReason({ ...dm, authorUserId: 'usr_bo' }, 'usr_ada')).toBe('dm');
});

test('a Channel message notifies only the humans it mentions or answers', () => {
    expect(messageNotificationReason(channel, 'usr_ada')).toBeNull();
    expect(
        messageNotificationReason({ ...channel, mentionedUserIds: ['usr_ada'] }, 'usr_ada')
    ).toBe('mention');
    expect(
        messageNotificationReason({ ...channel, replyToAuthorUserId: 'usr_ada' }, 'usr_ada')
    ).toBe('reply');
    expect(
        messageNotificationReason(
            { ...channel, mentionedUserIds: ['usr_ada'], replyToAuthorUserId: 'usr_ada' },
            'usr_ada'
        )
    ).toBe('mention');
    expect(messageNotificationReason({ ...channel, mentionedUserIds: ['usr_bo'] }, 'usr_ada')).toBe(
        null
    );
});

test('a Captain chat message notifies its subscribed members, and others only when named', () => {
    const captain = { ...channel, conversationKind: 'captain' } as const;
    expect(messageNotificationReason(captain, 'usr_ada', { subscribed: true })).toBe('subscribed');
    expect(messageNotificationReason(captain, 'usr_ada')).toBeNull();
    expect(
        messageNotificationReason({ ...captain, mentionedUserIds: ['usr_ada'] }, 'usr_ada', {
            subscribed: true,
        })
    ).toBe('mention');
    expect(
        messageNotificationReason({ ...captain, authorUserId: 'usr_ada' }, 'usr_ada', {
            subscribed: true,
        })
    ).toBeNull();
    expect(messageNotificationReason(channel, 'usr_ada', { subscribed: true })).toBeNull();
});

test('a message in a Task notifies the author of its origin Message without a mention', () => {
    const inTask = { ...channel, taskOriginAuthorUserId: 'usr_ada' };
    expect(messageNotificationReason(inTask, 'usr_ada')).toBe('reply');
    expect(messageNotificationReason(inTask, 'usr_bo')).toBeNull();
    expect(messageNotificationReason({ ...inTask, authorUserId: 'usr_ada' }, 'usr_ada')).toBeNull();
    expect(messageNotificationCandidates(inTask)).toEqual(['usr_ada']);
});

test('a human is never notified about their own message', () => {
    const own = {
        ...channel,
        authorUserId: 'usr_ada',
        mentionedUserIds: ['usr_ada'],
        replyToAuthorUserId: 'usr_ada',
        taskOriginAuthorUserId: 'usr_ada',
    };
    expect(messageNotificationReason(own, 'usr_ada')).toBeNull();
    expect(messageNotificationReason({ ...own, conversationKind: 'dm' }, 'usr_ada')).toBeNull();
    expect(messageNotificationCandidates(own)).toEqual([]);
});

const turn: TaskTurnNotificationFacts = {
    messageIds: ['msg_1'],
    originMessageId: null,
    outcome: 'finished',
    starterUserId: 'usr_ada',
};

test('a settled Task turn notifies only the person who started the Task', () => {
    expect(taskTurnNotificationReason(turn, 'usr_ada')).toBe('task-finished');
    expect(taskTurnNotificationReason(turn, 'usr_bo')).toBeNull();
    expect(taskTurnNotificationReason({ ...turn, starterUserId: null }, 'usr_ada')).toBeNull();
});

test('a finished turn needs a message, and a failed one notifies without any', () => {
    const silent = { ...turn, messageIds: [] };
    expect(taskTurnNotificationReason(silent, 'usr_ada')).toBeNull();
    expect(taskTurnNotificationReason({ ...silent, outcome: 'failed' }, 'usr_ada')).toBe(
        'task-failed'
    );
});

test('a Task started from a Message leaves its turns to the message rule', () => {
    const fromMessage = { ...turn, originMessageId: 'msg_origin' };
    expect(taskTurnNotificationReason(fromMessage, 'usr_ada')).toBeNull();
    expect(taskTurnNotificationReason({ ...fromMessage, outcome: 'failed' }, 'usr_ada')).toBeNull();
});

test('candidates are the named humans the rule notifies, once each', () => {
    expect(
        messageNotificationCandidates({
            ...channel,
            authorUserId: 'usr_bo',
            mentionedUserIds: ['usr_ada', 'usr_bo', 'usr_cass'],
            replyToAuthorUserId: 'usr_ada',
        })
    ).toEqual(['usr_ada', 'usr_cass']);
});
