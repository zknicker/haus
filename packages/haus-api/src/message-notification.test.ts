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
    betweenCaptains: false,
    conversationKind: 'channel',
    mentionedUserIds: [],
    notifiedUserIds: [],
    progress: false,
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

test('text from a running turn notifies only who it mentions, and its count at the end everyone else', () => {
    const text = {
        ...channel,
        conversationKind: 'captain',
        mentionedUserIds: ['usr_bo'],
        progress: true,
        taskOriginAuthorUserId: 'usr_ada',
    } as const;
    const reasons = (message: MessageNotificationFacts) => [
        messageNotificationReason(message, 'usr_ada'),
        messageNotificationReason(message, 'usr_bo'),
        messageNotificationReason(message, 'usr_cass', { subscribed: true }),
    ];
    expect(reasons(text)).toEqual([null, 'mention', null]);
    expect(messageNotificationCandidates(text)).toEqual(['usr_bo']);
    const counted = { ...text, notifiedUserIds: ['usr_bo'], progress: false };
    expect(reasons(counted)).toEqual(['reply', null, 'subscribed']);
    expect(reasons({ ...text, conversationKind: 'dm' })).toEqual([null, 'mention', null]);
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

test('what one Captain sends another notifies nobody it does not name', () => {
    const between = { ...channel, betweenCaptains: true, conversationKind: 'captain' } as const;
    expect(messageNotificationReason(between, 'usr_ada', { subscribed: true })).toBeNull();
    expect(
        messageNotificationReason({ ...between, mentionedUserIds: ['usr_ada'] }, 'usr_ada', {
            subscribed: true,
        })
    ).toBe('mention');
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
    steererUserId: null,
};

test('a finished Task turn that posted notifies only the person who started the Task', () => {
    expect(taskTurnNotificationReason(turn, 'usr_ada')).toBe('task-finished');
    expect(taskTurnNotificationReason(turn, 'usr_bo')).toBeNull();
    expect(taskTurnNotificationReason({ ...turn, starterUserId: null }, 'usr_ada')).toBeNull();
    expect(taskTurnNotificationReason({ ...turn, messageIds: [] }, 'usr_ada')).toBeNull();
});

test('a failed Task turn notifies whoever steered it, not the person who started the Task', () => {
    const failed = {
        ...turn,
        messageIds: [],
        originMessageId: 'msg_origin',
        outcome: 'failed',
        steererUserId: 'usr_bo',
    } as const;
    expect(taskTurnNotificationReason(failed, 'usr_bo')).toBe('task-failed');
    expect(taskTurnNotificationReason(failed, 'usr_ada')).toBeNull();
});

test('a Task started from a Message leaves its finished turns to the message rule', () => {
    const fromMessage = { ...turn, originMessageId: 'msg_origin' };
    expect(taskTurnNotificationReason(fromMessage, 'usr_ada')).toBeNull();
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
