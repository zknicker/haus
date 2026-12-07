import type * as z from 'zod';
import { AgentCliError } from '../agent-error.ts';
import { formatHistoryLine, shortMessageId } from '../agent-format.ts';
import type { ParsedArgs } from '../parse.ts';
import { assertAgentTarget } from './agent-command-utils.ts';
import { positionalTask } from './agent-task-actions.ts';
import {
    describeTask,
    type TaskDeps,
    taskAttachPullRequestSchema,
    taskPlaceLine,
    taskStartSchema,
} from './agent-task-view.ts';

const savedStartFlags = [
    '--attach-drive',
    '--from',
    '--issue',
    '--machine',
    '--model',
    '--ref',
    '--repo',
    '--request-id',
    '--title',
] as const;

const maxAttachedDriveFiles = 5;

export async function runTaskStart(args: ParsedArgs, deps: TaskDeps): Promise<number> {
    if (args.flags['--send-draft']) {
        return await runTaskStartDraft(args, deps);
    }
    const target = args.values['--target'];
    const from = args.values['--from'];
    if (target !== undefined) {
        assertAgentTarget(target);
    }
    if (from !== undefined && target === undefined) {
        throw new AgentCliError('INVALID_ARG', '--from needs the chat it is in as --target.', {
            nextAction: 'haus task start --target "#security" --from 1a2b3c4d < brief.md',
        });
    }
    const rawBrief = (await deps.readStdin()).trim();
    if (!rawBrief) {
        throw new AgentCliError('INVALID_ARG', 'Give the brief on stdin.', {
            nextAction: 'haus task start --title "Rotate the signing key" < brief.md',
        });
    }
    const attachedDrive = parseAttachDrivePaths(args);
    const brief = appendAttachedDriveFiles(rawBrief, attachedDrive);
    const issue = args.values['--issue'];
    const body = {
        brief,
        from,
        issue,
        machine: args.values['--machine'],
        model: args.values['--model'],
        ref: args.values['--ref'],
        repo: args.values['--repo'],
        requestId: args.values['--request-id'],
        target,
        title: args.values['--title'],
    };
    return await startTask(deps, body, target, [
        ...(from && target
            ? [
                  `It shows under message ${shortMessageId(from)} in ${target} with its state and newest messages, and that message's author follows it.`,
              ]
            : []),
        ...(issue ? [`${issue} is assigned to it, in the state it had.`] : []),
    ]);
}

async function runTaskStartDraft(args: ParsedArgs, deps: TaskDeps) {
    const target = args.values['--target'];
    if (target === undefined) {
        throw new AgentCliError(
            'INVALID_ARG',
            '--send-draft needs --target, the chat that held the start.',
            {
                nextAction: 'haus task start --send-draft --target "#security"',
            }
        );
    }
    assertAgentTarget(target);
    const extra = savedStartFlags.filter((flag) => args.values[flag] !== undefined);
    if (extra.length > 0) {
        throw new AgentCliError(
            'INVALID_ARG',
            `--send-draft starts the saved brief with its saved flags; drop ${extra.join(', ')}.`,
            { nextAction: `haus task start --send-draft --target "${target}"` }
        );
    }
    if (!deps.stdinIsTty && (await deps.readStdin()).trim()) {
        throw new AgentCliError(
            'INVALID_ARG',
            '--send-draft starts the saved brief; give no brief on stdin. To change it, run haus task start with the new brief.'
        );
    }
    return await startTask(deps, { sendDraft: true, target }, target, [
        'It started from the saved draft: the same brief, flags, and request id.',
    ]);
}

async function startTask(
    deps: TaskDeps,
    body: Record<string, unknown>,
    target: string | undefined,
    facts: string[]
) {
    const response = await deps.client.request('/api/agent/tasks/start', taskStartSchema, {
        body,
        method: 'POST',
    });
    if (response.state === 'held') {
        deps.write(renderHeldStart(target ?? 'the chat', response));
        return 0;
    }
    deps.write(
        [
            describeTask(response.task),
            `Its brief is its first message, and it is starting on it. Task target: ${response.target}`,
            ...facts,
            'Your Captain panel lists it under Crew.',
            'You hear when each of its turns ends; its chat holds what it did.',
            '',
        ].join('\n')
    );
    return 0;
}

function renderHeldStart(target: string, held: Extract<TaskStartResponse, { state: 'held' }>) {
    const lines = [
        `Freshness hold: showing latest ${held.shownMessages.length} of ${held.newMessageCount} newer messages.`,
        ...(held.omittedMessageCount > 0
            ? [
                  `${held.omittedMessageCount} earlier newer messages were omitted. Use haus message read --target "${target}" to review them.`,
              ]
            : []),
        'The Task was not started; its brief and flags are saved as a draft. Review this context.',
        '',
        ...held.shownMessages.map(formatHistoryLine),
        '',
        'Choose one path:',
        '- If what you just read settles the request (for example, someone already did it, or it was called off), start nothing.',
        '- Revise: run haus task start again with the new brief and flags; it replaces the saved draft.',
        `- Start unchanged: haus task start --send-draft --target "${target}"`,
    ];
    return `${lines.join('\n')}\n`;
}

type TaskStartResponse = z.infer<typeof taskStartSchema>;

export async function runTaskAttachPullRequest(args: ParsedArgs, deps: TaskDeps): Promise<number> {
    const url = args.positionals[1]?.trim();
    if (!url) {
        throw new AgentCliError('INVALID_ARG', 'Give the pull request URL after the Task id.', {
            nextAction: 'haus task attach-pr k3mq7xta https://github.com/owner/repo/pull/12',
        });
    }
    const { pullRequest, task } = await deps.client.request(
        '/api/agent/tasks/attach-pr',
        taskAttachPullRequestSchema,
        { body: { task: positionalTask(args), url }, method: 'POST' }
    );
    deps.write(
        [
            `Attached ${pullRequest.repository}#${pullRequest.number} to ${task.shortId}. When it becomes ready for review or its checks finish, Haus wakes the Task.`,
            taskPlaceLine(task.shortId),
            '',
        ].join('\n')
    );
    return 0;
}

function parseAttachDrivePaths(args: ParsedArgs) {
    const raw =
        args.valueLists?.['--attach-drive'] ??
        (args.values['--attach-drive'] ? [args.values['--attach-drive']] : []);
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const value of raw) {
        const normalized = value
            .trim()
            .replace(/^drive:\/\//u, '')
            .replace(/^drive\//u, '')
            .replace(/^\/+/u, '');
        if (
            !normalized ||
            normalized.split('/').some((segment) => segment === '' || segment === '..')
        ) {
            throw new AgentCliError(
                'INVALID_ARG',
                `Invalid --attach-drive path "${value}". Give a clean Drive path such as projects/GEN/runbook.md.`
            );
        }
        if (!seen.has(normalized)) {
            seen.add(normalized);
            unique.push(normalized);
        }
    }
    if (unique.length > maxAttachedDriveFiles) {
        throw new AgentCliError(
            'INVALID_ARG',
            `--attach-drive takes at most ${maxAttachedDriveFiles} Drive paths.`
        );
    }
    return unique;
}

function appendAttachedDriveFiles(brief: string, paths: readonly string[]) {
    const missing = paths.filter((path) => !brief.includes(`drive://${path}`));
    if (missing.length === 0) {
        return brief;
    }
    const lines = missing.map((path) => `- [${path}](drive://${path})`);
    return `${brief}\n\nAttached Drive files:\n${lines.join('\n')}`;
}
