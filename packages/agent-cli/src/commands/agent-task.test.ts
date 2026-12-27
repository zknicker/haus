import { expect, test } from 'bun:test';
import { AgentCliError } from '../agent-error.ts';
import { runTaskArchive, runTaskRename } from './agent-task-actions.ts';
import { runTaskAttachPullRequest, runTaskStart } from './agent-task-place-actions.ts';
import { args, harness, task } from './agent-task.fixture.ts';

const startArgs = {
    '--from': 'msg_1a2b3c4d5e6f',
    '--issue': 'SEC-12',
    '--target': '#security',
    '--title': 'Rotate the signing key',
};

const started = { state: 'started', target: 'task:k3mq7xta', task };

test('start sends the brief from stdin and says who sees the Task, never that its work began', async () => {
    const { calls, lines, run } = harness(() => started);

    await run(runTaskStart, args({ values: { ...startArgs, '--request-id': 'req-1' } }));

    expect(calls[0]?.route).toBe('/api/agent/tasks/start');
    expect(calls[0]?.input?.body).toEqual({
        brief: 'From stdin',
        from: 'msg_1a2b3c4d5e6f',
        issue: 'SEC-12',
        machine: undefined,
        model: undefined,
        requestId: 'req-1',
        target: '#security',
        title: 'Rotate the signing key',
    });
    expect(lines.join('')).toBe(
        [
            'k3mq7xta "Rotate the signing key" · started by @kit',
            'Task target: task:k3mq7xta',
            'Your note is the first message in the Task chat.',
            "It shows under message 1a2b3c4d in #security with its title and status, and that message's author follows it.",
            'SEC-12 is assigned to it, in the state it had.',
            'Use haus task list to see your active Tasks.',
            'You hear when a turn you asked for ends; its chat holds what it did.',
            '',
        ].join('\n')
    );
});

test('an Issue alone starts crew with no invented message or terminal read', async () => {
    for (const stdin of [null, '', '  ']) {
        const { run, calls, lines } = harness(() => started, stdin);
        await run(runTaskStart, args({ values: { '--issue': 'SEC-12' } }));
        expect(calls[0]?.input?.body).toMatchObject({ issue: 'SEC-12' });
        expect(calls[0]?.input?.body).not.toHaveProperty('brief');
        expect(lines.join('')).toContain('The Issue starts the Task without a chat message.');
        await expect(run(runTaskStart, args())).rejects.toThrow('Give the brief');
        expect(calls).toHaveLength(1);
    }
});

test('the CLI bounds only the extra Issue note and never starts with a truncated request', async () => {
    const note = '💡'.repeat(200);
    const long = note + '!';
    const values = { '--issue': 'SEC-12' };
    const over = harness(() => started, long);
    await expect(over.run(runTaskStart, args({ values }))).rejects.toThrow('No Task started');
    expect(over.calls).toHaveLength(0);
    await over.run(runTaskStart, args());
    expect(over.calls[0]?.input?.body).toMatchObject({ brief: long });
    const fit = harness(() => started, note);
    await fit.run(
        runTaskStart,
        args({ values, valueLists: { '--attach-drive': ['projects/SEC/report.md'] } })
    );
    expect(fit.calls[0]?.input?.body).toMatchObject({
        brief: expect.stringContaining(note + '\n\nAttached Drive files:'),
    });
});

test('start --attach-drive appends deduped Drive links and rejects invalid or >5 paths', async () => {
    const { calls, run } = harness(() => started, 'Update the hoodie listing.');

    await run(
        runTaskStart,
        args({
            valueLists: {
                '--attach-drive': [
                    'drive/projects/JOYH/runbook.md',
                    'projects/JOYH/runbook.md',
                    'projects/JOYH/pricing.md',
                ],
            },
            values: { ...startArgs, '--attach-drive': 'projects/JOYH/pricing.md' },
        })
    );

    expect(calls[0]?.input?.body).toMatchObject({
        brief: [
            'Update the hoodie listing.',
            '',
            'Attached Drive files:',
            '- [projects/JOYH/runbook.md](drive://projects/JOYH/runbook.md)',
            '- [projects/JOYH/pricing.md](drive://projects/JOYH/pricing.md)',
        ].join('\n'),
    });

    await expect(
        run(
            runTaskStart,
            args({
                valueLists: { '--attach-drive': ['../secret.md'] },
                values: { '--attach-drive': '../secret.md' },
            })
        )
    ).rejects.toThrow(AgentCliError);

    await expect(
        run(
            runTaskStart,
            args({
                valueLists: {
                    '--attach-drive': ['a.md', 'b.md', 'c.md', 'd.md', 'e.md', 'f.md'],
                },
                values: { '--attach-drive': 'f.md' },
            })
        )
    ).rejects.toThrow('at most 5');
});

test('start names a repo, none, or neither, and refuses both at once', async () => {
    const { calls, run } = harness(() => started);

    await run(runTaskStart, args({ values: { '--repo': 'acme/api' } }));
    await run(runTaskStart, args({ flags: { '--no-repo': true } }));
    await run(runTaskStart, args({}));
    await expect(
        run(runTaskStart, args({ flags: { '--no-repo': true }, values: { '--repo': 'acme/api' } }))
    ).rejects.toThrow('not both');

    expect(calls.map((call) => call.input?.body)).toMatchObject([
        { repo: 'acme/api' },
        { repo: null },
        { repo: undefined },
    ]);
});

test('a held start says its brief is saved and how to start it, revise it, or let it go', async () => {
    const { lines, run } = harness(() => ({
        formalMentionCount: 0,
        newMessageCount: 1,
        omittedMessageCount: 0,
        shownMessages: [],
        state: 'held',
    }));

    await run(runTaskStart, args({ values: { '--target': '#security' } }));

    expect(lines.join('')).toBe(
        [
            'Freshness hold: showing latest 0 of 1 newer messages.',
            'The Task was not started; the request is saved as a draft. Review this context.',
            '',
            '',
            'Choose one path:',
            '- If what you just read settles the request (for example, someone already did it, or it was called off), start nothing.',
            '- Revise: run haus task start again with your changes; it replaces the saved draft.',
            '- Start unchanged: haus task start --send-draft --target "#security"',
            '',
        ].join('\n')
    );
});

test('--send-draft starts the saved draft by its target alone', async () => {
    const { calls, lines, run } = harness(() => started, '');

    await run(
        runTaskStart,
        args({ flags: { '--send-draft': true }, values: { '--target': '#security' } })
    );

    expect(calls.map((call) => call.input?.body)).toEqual([
        { sendDraft: true, target: '#security' },
    ]);
    expect(lines.join('')).toContain(
        'It started from the saved draft: the same request and request id.'
    );
});

test('--send-draft from an interactive terminal never waits on stdin', async () => {
    const { calls, run } = harness(() => started, null);

    await run(
        runTaskStart,
        args({ flags: { '--send-draft': true }, values: { '--target': '#security' } })
    );

    expect(calls.map((call) => call.input?.body)).toEqual([
        { sendDraft: true, target: '#security' },
    ]);
});

test('--send-draft refuses a brief or start flags of its own before asking the Server', async () => {
    const draft = (values: Record<string, string>, stdin = '') => {
        const { calls, run } = harness(() => started, stdin);
        return {
            calls,
            result: run(
                runTaskStart,
                args({
                    flags: { '--send-draft': true },
                    values: { '--target': '#security', ...values },
                })
            ),
        };
    };
    const flagged = draft({ '--title': 'New title' });
    await expect(flagged.result).rejects.toThrow('drop --title');
    expect(flagged.calls).toHaveLength(0);
    const piped = draft({}, 'A new brief');
    await expect(piped.result).rejects.toThrow('give no brief on stdin');
    expect(piped.calls).toHaveLength(0);
    const untargeted = harness(() => started, '');
    await expect(
        untargeted.run(runTaskStart, args({ flags: { '--send-draft': true } }))
    ).rejects.toThrow('--send-draft needs --target');
});

test('start needs the chat of its origin message before asking the Server', async () => {
    const { calls, run } = harness(() => started);
    await expect(
        run(runTaskStart, args({ values: { '--from': 'msg_1a2b3c4d5e6f' } }))
    ).rejects.toThrow('--from needs the chat it is in as --target.');
    expect(calls).toHaveLength(0);
});

test('archive takes a short id, a task: target, or a full id', async () => {
    const archivedAt = '2026-11-05T09:00:00.000Z';
    const { calls, lines, run } = harness(() => ({ task: { ...task, archivedAt } }));
    await run(runTaskArchive, args({ positionals: ['task:k3mq7xta'] }));
    await run(runTaskArchive, args({ positionals: ['tsk_12'] }));
    expect(calls.map((call) => call.input?.body)).toEqual([
        { expectedVersion: undefined, task: 'k3mq7xta' },
        { expectedVersion: undefined, task: 'tsk_12' },
    ]);
    expect(lines[0]).toBe(
        'k3mq7xta is archived. Its session is freed, it leaves the sidebar, and its pending reminders are canceled.\n'
    );
});

test('archive refuses an Issue code before asking the Server', async () => {
    const { calls, run } = harness(() => ({ task }));
    await expect(run(runTaskArchive, args({ positionals: ['SEC-12'] }))).rejects.toThrow(
        'needs a Task short id like k3mq7xta'
    );
    expect(calls).toHaveLength(0);
});

test('rename sends the name and says where it shows', async () => {
    const title = 'Count merged pull requests';
    const { calls, lines, run } = harness(() => ({ task: { ...task, title } }));
    await run(runTaskRename, args({ positionals: ['task:k3mq7xta', ` ${title} `] }));
    await run(
        runTaskRename,
        args({ flags: { '--replace': true }, positionals: ['k3mq7xta', title] })
    );
    expect(calls.map((call) => call.input?.body)).toEqual([
        { task: 'k3mq7xta', title },
        { replace: true, task: 'k3mq7xta', title },
    ]);
    expect(lines[0]).toBe('k3mq7xta is now “Count merged pull requests” in people’s sidebars.\n');
});

test('rename needs a name before asking the Server', async () => {
    const { calls, run } = harness(() => ({ task }));
    await expect(run(runTaskRename, args({ positionals: ['k3mq7xta'] }))).rejects.toThrow(
        'Give the name after the Task id.'
    );
    expect(calls).toHaveLength(0);
});

test('attach-pr attaches the pull request and names the Task target', async () => {
    const url = 'https://github.com/haus/haus/pull/12';
    const { calls, lines, run } = harness(() => ({
        pullRequest: { number: 12, repository: 'haus/haus', url },
        task,
    }));
    await run(runTaskAttachPullRequest, args({ positionals: ['k3mq7xta', url] }));
    expect(calls[0]?.input?.body).toEqual({ task: 'k3mq7xta', url });
    expect(lines.join('')).toBe(
        'Attached haus/haus#12 to k3mq7xta. When it becomes ready for review or its checks finish, Haus wakes the Task.\nTask target: task:k3mq7xta\n'
    );
});

test('a refusal from the Server reaches the caller untouched', async () => {
    const { run } = harness(() => {
        throw new AgentCliError('TASK_NOT_FOUND', 'No task is k3mq7xta.');
    });
    await expect(run(runTaskArchive, args({ positionals: ['k3mq7xta'] }))).rejects.toMatchObject({
        code: 'TASK_NOT_FOUND',
    });
});
