import { expect, test } from 'bun:test';
import { getManualTopic, manualTopics } from './index.ts';

test('the tasks topic says a Task is crew with its own chat', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain('A standalone Task needs no Issue.');
    expect(body).not.toContain('When to start one');
    expect(body).toContain('A Task does not mark work as yours; claim the request first');
    expect(body).toContain('It is unread only for its followers');
    expect(body).toContain(
        'You do not follow your own crew; you hear when a turn you asked for ends, when its pull request merges, and when someone else archives it.'
    );
});

test('a home Project Task starts with an active Issue or a request on stdin', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain(
        '`haus task start --title "Rotate the signing key" --target "#security" --from <messageId> <<< "Rotate the exposed key."`'
    );
    expect(body).toContain(
        '`haus task start --issue GEN-12 --target "#security" --from <messageId>`'
    );
    expect(body).toContain('A backlog Issue needs a note');
    expect(body).toContain('200 characters for what it leaves out');
    expect(body).toContain('The Task looks up the rest with its own tools.');
    expect(body).not.toContain('make it complete');
    expect(body).not.toContain('longer than a reply');
    expect(body).toContain('a newer message there holds the start, which writes nothing');
    expect(body).toContain('`--repo owner/name` (with `--ref`)');
    expect(body).toContain('`--request-id` makes a retry return the same Task.');
    expect(body).toContain(
        'Work for another Project goes on its board as an Issue assigned to one of its Captains (`haus issue create --project TECH --assignee @forge`), and its Captain starts the Task.'
    );
    for (const removed of ['--project SEC` names', '--description -', 'in a channel or a DM']) {
        expect(body).not.toContain(removed);
    }
});

test('the Captain hears the turns it asked for and how work ends, and task send messages a Task', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain('they hear if it fails, and you get no notice.');
    expect(body).toContain('`haus message read --target task:k3mq7xta --unread` reads what is new');
    expect(body).toContain('someone who asked you for the work hears from you, where they asked.');
    expect(body).not.toContain('haus task report');
    expect(body).toContain('Only the Task itself posts there with `message send`.');
    expect(body).toContain(
        'Its Captain, its parent Task or a Captain @mentioned in it sends to it'
    );
    expect(body).toContain('`TASK_SEND_NOT_CAPTAIN`');
    expect(body).toContain('`haus task send k3mq7xta <<< "Keep the old column names."`');
    expect(body).toContain('`--delivery steer` (the default)');
    expect(body).toContain('A send to an archived Task brings it back.');
    expect(body).not.toContain('`haus message send --target task:k3mq7xta`');
});

test('a Task without a chosen name names itself, in the form the team rules set', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain('`haus task rename k3mq7xta "<name>"`');
    expect(body).toContain('`drive/haus/AGENTS.md` sets the form.');
    expect(body).toContain('`TASK_NAME_CHOSEN`');
});

test('pull requests, reminders and archive work on the Task', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain('`haus task attach-pr k3mq7xta <url>`');
    expect(body).toContain('A merged pull request never ends the Task.');
    expect(body).toContain('`haus task archive k3mq7xta`');
    expect(body).toContain('`haus task unarchive k3mq7xta` restores it without starting a turn');
    expect(body).toContain('`TASK_RECURRING_REMINDER`');
    expect(body).toContain('`haus reminder schedule --target task:k3mq7xta');
    expect(body).toContain('Archiving a Task cancels its pending reminders');
    expect(getManualTopic('reminder')?.body).toContain('pass `--target task:k3mq7xta` instead');
    for (const removed of ['haus task state', 'haus task assign', 'haus task update']) {
        expect(body).not.toContain(removed);
    }
});

test('a Task link wakes nobody, and a bare code names an Issue', () => {
    const body = getManualTopic('tasks')?.body ?? '';
    expect(body).toContain('a link wakes nobody');
    expect(body).toContain('A bare code like `GEN-12` names an Issue, never a Task.');
});

test('no Manual topic teaches boards, columns, pickup-note threads, or work threads', () => {
    expect(getManualTopic('boards')).toBeNull();
    expect(getManualTopic('thread')).toBeNull();
    for (const topic of manualTopics) {
        expect(topic.body).not.toContain('haus thread');
    }
    for (const id of ['tasks', 'replies', 'claims']) {
        const body = getManualTopic(id)?.body ?? '';
        expect(body).not.toContain('haus board');
        expect(body).not.toContain('haus task move');
        expect(body).not.toContain('haus task create');
        expect(body).not.toContain('no pickup note');
        expect(body).not.toContain('pickup note in a channel');
        expect(body).not.toContain('work thread');
        expect(body).not.toContain('Thread on the newest');
    }
});

test('the issues topic teaches the queue, claiming, and explicit state edits', () => {
    const topic = getManualTopic('issues');
    expect(topic?.id).toBe('issues');
    expect(topic?.body).toContain(
        '`haus issue list` shows the open Issues assigned to you, by priority then age, the order the people who set them want.'
    );
    expect(topic?.body).toContain('--assignee me --expect-assignee none');
    expect(topic?.body).toContain('Starting a Task with `--issue` moves it to `in_progress`');
    expect(topic?.body).toContain('ISSUE_ASSIGNEE_ARCHIVED');
    expect(topic?.body).not.toContain('You are woken');
    expect(getManualTopic('inbox')?.body).toContain(
        "In your Project's Tasks you hear what @mentions you, the claims assigned to you, and what you follow"
    );
    expect(getManualTopic('inbox')?.body).toContain(
        "You can read every channel and Task, and post in your Captain chat and the channels you're in."
    );
    expect(getManualTopic('inbox')?.body).toContain(
        'You hear when a turn you asked your crew for ends'
    );
});

test('another Project is asked by an assigned Issue on its board, with no @mention', () => {
    const body = getManualTopic('issues')?.body ?? '';
    expect(body).toContain('haus issue create --project TECH --assignee @forge');
    expect(body).toContain('every update on the Issue then names it');
    expect(body).toContain(
        '`haus server info --projects` names its Captains and `--agents` says what each owns'
    );
    expect(body).toContain('whether the work is already tracked');
    expect(body).toContain('The assignment notifies them, so no @mention or message is needed');
    expect(body).toContain('Filing subscribes you');
    expect(body).toContain('`haus issue subscribe GEN-12` and `unsubscribe`');
    expect(body).toContain('One assigned to you is work in your lane like any other');
    for (const code of [
        'ISSUE_PROJECT_NOT_HOME',
        'ISSUE_ASSIGNEE_REQUIRED',
        'ISSUE_ASSIGNEE_NOT_IN_PROJECT',
    ]) {
        expect(body).toContain(code);
    }
    expect(getManualTopic('channel')?.body).toContain(
        'work someone should track is an Issue (see issues)'
    );
});

test('work split for other Agents is Issues; a claim stays inside the conversation', () => {
    const body = getManualTopic('claims')?.body ?? '';
    expect(body).toContain('genuinely new work inside a conversation');
    expect(body).toContain(
        'is an Issue: file one for each piece with `haus issue create` and assign it (see issues)'
    );
    expect(body).not.toContain('for others to claim');
});
