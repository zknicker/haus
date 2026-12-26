import { expect, test } from 'bun:test';
import type { AgentIssueAssignment } from '@haus/api';
import { composeInboxNotice } from './inbox-format.ts';
import { composeIssueAssignmentInput, composeIssueEventInput } from './inbox-issue-format.ts';

const assignment: AgentIssueAssignment = {
    by: '@ada',
    byAgent: false,
    code: 'GEN-12',
    id: 'issue-assign:iss_12:2',
    issueId: 'iss_12',
    priority: 'high',
    state: 'todo',
    title: 'Rotate the\n deploy key',
};

test("a Captain's assignment run also names the crew recipe, with no rule for when to use it", () => {
    const guidance = composeIssueAssignmentInput([assignment], 'captain').split('\n').at(-1);
    expect(guidance).toBe(
        '`haus issue show <code>` prints an Issue with its comments, and `haus issue list` is your whole queue, by priority then age. To mark your own work in progress, run `haus issue update <code> --state in_progress`. `haus task start --issue <code>` assigns the Issue to a crew Task and moves it to `in_progress`. A note on stdin adds any missing context.'
    );
    expect(guidance).not.toContain('longer than a reply');
});

test('an assignment run lists each Issue and teaches the queue once', () => {
    expect(
        composeIssueAssignmentInput(
            [assignment, { ...assignment, by: null, code: 'GEN-9' }],
            'task'
        )
    ).toBe(
        [
            '2 Issues assigned to you:',
            '[Haus issue assignment GEN-12 priority=high state=todo by=@ada] Rotate the deploy key',
            '[Haus issue assignment GEN-9 priority=high state=todo] Rotate the deploy key',
            '',
            '`haus issue show <code>` prints an Issue with its comments, and `haus issue list` is your whole queue, by priority then age. To mark your own work in progress, run `haus issue update <code> --state in_progress`.',
        ].join('\n')
    );
});

test('an idle pickup keeps routine progress on the Issue and Task', () => {
    const guidance = composeIssueAssignmentInput(
        [{ ...assignment, pickup: { channelId: 'cht_tech', channelName: 'tech' } }],
        'captain'
    );
    expect(guidance).toContain('GEN-12 is an idle pickup.');
    expect(guidance).toContain('haus issue wait GEN-12');
    expect(guidance).toContain('routine progress on GEN-12 and its linked Task');
    expect(guidance).toContain(
        'Post in your Captain chat only when a person needs to act or change plans'
    );
    expect(guidance).not.toContain('#');
});

test('an event run quotes a comment and names state changes and closed sub-issues', () => {
    const { priority: _priority, state: _state, ...base } = assignment;
    expect(
        composeIssueEventInput([
            {
                ...base,
                change: {
                    body: 'Is the old\nkey revoked?',
                    commentId: 'icm_1',
                    kind: 'commented',
                    mentioned: true,
                    truncated: true,
                },
                id: 'issue-event:iss_12:icm_1',
            },
            {
                ...base,
                by: 'task:k3mq7xta',
                byAgent: true,
                change: { from: 'todo', kind: 'state_changed', to: 'done' },
                id: 'issue-event:iss_12:iev_1',
            },
            {
                ...base,
                change: { kind: 'sub_issues_closed', total: 3 },
                id: 'issue-event:iss_12:iev_2',
            },
        ])
    ).toBe(
        [
            '3 updates on Issues:',
            '[Haus issue comment GEN-12 commentId=icm_1 mentioned you by=@ada] Rotate the deploy key',
            '> Is the old key revoked? …',
            '[Haus issue state GEN-12 todo→done by=task:k3mq7xta] Rotate the deploy key',
            '[Haus issue sub-issues closed GEN-12 total=3 by=@ada] Rotate the deploy key',
            '',
            '`haus issue show <code>` prints the whole Issue, and `haus issue comment <code> --reply-to <commentId>` answers a comment on it. An update that needs nothing from you needs no reply, and `haus issue unsubscribe <code>` stops an Issue you no longer need to hear.',
        ].join('\n')
    );
});

test('an update on an Issue filed for someone names their message and how to answer there', () => {
    const { priority: _priority, state: _state, ...base } = assignment;
    const event = {
        ...base,
        askedIn: { messageId: 'msg_1a2b3c4d5e6f', target: '#product' },
        by: '@forge',
        byAgent: true,
        change: {
            body: 'Yes, since 34.0.',
            commentId: 'icm_1',
            kind: 'commented',
            truncated: false,
        },
        id: 'issue-event:iss_12:icm_1',
    } as const;
    const lines = composeIssueEventInput([
        event,
        { ...event, askedIn: { ...event.askedIn, target: 'task:k3mq7xta' } },
    ]).split('\n');
    expect(lines[3]).toBe(
        '  asked in #product msg=1a2b3c4d: `haus message send --target "#product" --reply-to 1a2b3c4d`'
    );
    expect(lines[6]).toBe('  asked in task:k3mq7xta msg=1a2b3c4d: `haus task send k3mq7xta`');
    expect(lines.at(-1)).toEndWith(
        'Whoever wrote that message reads that chat, not the Issue, so an answer reaches them when you post it there with the command on its line.'
    );
});

test('a busy notice counts Issue items without their content', () => {
    expect(
        composeInboxNotice([], 0, { issueItems: { ids: ['issue-assign:iss_12:2'], total: 3 } })
    ).toBe(
        [
            '[Haus inbox notice:',
            '3 Issue updates for you',
            ']',
            'Their details arrive in your next turn. Keep working; the notice is not itself a request, so do not acknowledge it.',
        ].join('\n')
    );
});

test('the crew can ask for an Issue decision without a Captain pickup announcement', () => {
    const crew = composeIssueAssignmentInput([{ ...assignment, canWait: true }], 'task');
    expect(crew).toContain('haus decision ask --issue GEN-12');
    expect(crew).toContain('--dependency');
    expect(crew).not.toContain('idle pickup');
    expect(composeIssueAssignmentInput([assignment], 'task')).not.toContain('decision ask --issue');
});
