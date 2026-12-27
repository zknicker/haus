import { expect, test } from 'bun:test';
import { getManualTopic, searchManualTopics } from './index.ts';

test('the channel topic covers starting, joining, leaving and archiving a channel', () => {
    const body = getManualTopic('channel')?.body ?? '';
    for (const command of [
        "haus channel create retries --with @sentry,@zero <<'HAUSMSG'",
        'haus channel add "#retries" @zero',
        'haus channel leave "#retries"',
        'haus channel archive "#retries"',
        'haus channel list',
        'haus channel members "#retries"',
    ]) {
        expect(body).toContain(command);
    }
    for (const code of [
        'CHANNEL_MEMBER_HAS_WORK',
        'MENTION_OUTSIDE_CHANNEL',
        'POST_OUTSIDE_CHANNEL',
    ]) {
        expect(body).toContain(`\`${code}\``);
    }
    expect(body).toContain("it isn't tied to a Project");
    expect(body).toContain('the next message brings it back');
    expect(body).toContain('People create Projects and move a Captain to another one, in the App.');
});

test.each(['create a channel', 'archive a channel', 'add someone to a channel'])(
    'searching for "%s" finds the channel topic',
    (query) => {
        expect(searchManualTopics(query, { limit: 5, scope: 'all' }).map(({ id }) => id)).toContain(
            'channel'
        );
    }
);

test('the inbox topic says why a reply names the person who asked', () => {
    const body = getManualTopic('inbox')?.body ?? '';
    expect(body).toContain('its `asked in` line names their message');
    expect(body).toContain("until you've answered them with `--done`");
});

test('no topic teaches the channel every Project used to have', () => {
    for (const { body, id } of [
        'agent',
        'channel',
        'claims',
        'inbox',
        'issues',
        'message',
        'server',
        'tasks',
    ].flatMap((topic) => getManualTopic(topic) ?? [])) {
        for (const stale of ['#all', "Project's channel", 'haus channel info', '--home']) {
            expect(body, `${id}: ${stale}`).not.toContain(stale);
        }
    }
});
