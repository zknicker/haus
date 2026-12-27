import { createAgentApiClient } from '../agent-api-client.ts';
import { readAgentStdin } from '../stdin.ts';
import type { SubCommand } from '../subcommand.ts';
import {
    runTaskArchive,
    runTaskList,
    runTaskRename,
    runTaskShow,
    runTaskUnarchive,
} from './agent-task-actions.ts';
import { TASK_SEND_SUBCOMMAND } from './agent-task-messages.ts';
import {
    issueNoteMaxChars,
    runTaskAttachPullRequest,
    runTaskStart,
} from './agent-task-place-actions.ts';
import { TASK_UNFOLLOW_SUBCOMMAND } from './agent-task-unfollow.ts';
import type { TaskDeps } from './agent-task-view.ts';

const idPositional = '<id>';

export const TASK_SUBCOMMANDS: SubCommand[] = [
    {
        examples: [
            'haus task start --title "Rotate the signing key" <<< "Rotate the exposed key and revoke the old one."',
            'haus task start --target "#security" --from 1a2b3c4d --issue SEC-12',
            'haus task start --send-draft --target "#security"',
        ],
        flags: [
            {
                description: 'The chat you are answering in; a newer message there holds the start',
                name: '--target',
                valueName: '<#channel|captain:@handle>',
            },
            {
                description: 'A message in --target that becomes the Task’s origin',
                name: '--from',
                valueName: '<messageId>',
            },
            {
                description:
                    'Title, up to 200 characters; defaults to the Issue title or the first line of the brief',
                name: '--title',
                valueName: '<text>',
            },
            {
                description:
                    'The Machine it runs on; defaults to your crew Machine, then the Project’s',
                name: '--machine',
                valueName: '<name>',
            },
            {
                description: 'The model it runs; defaults to your crew model, then your own',
                name: '--model',
                valueName: '<id>',
            },
            {
                description: `Assign an open Issue in your Project. Stdin adds a note of up to ${issueNoteMaxChars} characters.`,
                name: '--issue',
                valueName: '<code>',
            },
            {
                description: 'The Server repo the Task starts in; from a Task, defaults to its own',
                name: '--repo',
                valueName: '<owner/name>',
            },
            { description: 'Start it with no repo', name: '--no-repo' },
            {
                description: 'The ref it checks --repo out at',
                name: '--ref',
                valueName: '<ref>',
            },
            {
                description:
                    'Drive file to cite in the brief and preload into the Task (repeatable, up to 5)',
                name: '--attach-drive',
                valueName: '<path>',
            },
            {
                description: 'Your own id for this start; repeating it returns the same Task',
                name: '--request-id',
                valueName: '<id>',
            },
            {
                description: 'Start the request a freshness hold in --target saved, unchanged',
                name: '--send-draft',
            },
        ],
        name: 'start',
        notes: [
            'Starts crew in your home Project. From a Task, send a brief; the child runs on your Machine and starts in your repo and ref unless you name another. Only Captains can start from an Issue. The Task receives its Issue. Stdin adds a note to its chat and is required without an Issue or for a backlog Issue.',
            '--issue assigns the Issue to the new Task and moves it to in_progress. An Issue someone else holds returns ISSUE_TAKEN.',
            'The receipt prints its short id and where people see it. Pass --request-id to make a retry safe.',
            'A start held by newer messages in --target is saved for 10 minutes with its flags and request id; --send-draft starts it and passes the hold again.',
        ],
        positionals: [],
        run: (args) => runTaskStart(args, defaultDeps()),
        summary: 'Start a crew Task from an Issue or a brief',
        usage: 'haus task start [--title <text>] [--target <chat>] [--from <messageId>] [--repo <owner/name> | --no-repo] [--ref <ref>] [--attach-drive <path>] [--machine <name>] [--model <id>] [--issue <code>] [--request-id <id>] [--send-draft] [< brief]',
    },
    TASK_SEND_SUBCOMMAND,
    {
        examples: [
            'haus task list',
            'haus task list --all',
            'haus task list --all --project SEC',
            'haus task list --archived',
        ],
        flags: [
            { description: 'Every Task, not only the ones you started', name: '--all' },
            { description: 'Archived Tasks instead of active ones', name: '--archived' },
            {
                description: "One Project's Tasks, by its key",
                name: '--project',
                valueName: '<KEY>',
            },
        ],
        name: 'list',
        notes: [
            'Lists the active Tasks you started unless a flag widens it, newest first, at most 50 rows.',
        ],
        positionals: [],
        run: (args) => runTaskList(args, defaultDeps()),
        summary: 'List the active Tasks you started',
        usage: 'haus task list [--all] [--archived] [--project <KEY>]',
    },
    {
        examples: ['haus task show k3mq7xta'],
        flags: [],
        name: 'show',
        notes: [
            'Prints the Task, its target, its description, the messages that mention it, and its Reminders. Read its conversation with haus message read --target task:k3mq7xta.',
        ],
        positionals: [idPositional],
        run: (args) => runTaskShow(args, defaultDeps()),
        summary: 'Read one Task and what references it',
        usage: 'haus task show <id>',
    },
    {
        examples: ['haus task rename k3mq7xta "Count merged pull requests"'],
        flags: [
            {
                description: 'Replace a name someone chose, when a person asks for it',
                name: '--replace',
            },
        ],
        name: 'rename',
        notes: [
            'The name is the Task’s row in people’s sidebars, which shows about the first 25 characters. The team’s rules set its form. A name someone else chose stays unless you pass --replace.',
        ],
        positionals: [idPositional, '<name>'],
        run: (args) => runTaskRename(args, defaultDeps()),
        summary: 'Name a Task',
        usage: 'haus task rename <id> <name> [--replace]',
    },
    {
        examples: ['haus task archive k3mq7xta'],
        flags: [
            {
                description: 'Apply only if the Task is still at this version (show prints it)',
                name: '--expected-version',
                valueName: '<n>',
            },
        ],
        name: 'archive',
        notes: ["Archiving cancels the Task's pending reminders; its chat stays readable."],
        positionals: [idPositional],
        run: (args) => runTaskArchive(args, defaultDeps()),
        summary: 'Archive a Task',
        usage: 'haus task archive <id> [--expected-version <n>]',
    },
    {
        examples: ['haus task unarchive k3mq7xta'],
        flags: [
            {
                description: 'Apply only if the Task is still at this version (show prints it)',
                name: '--expected-version',
                valueName: '<n>',
            },
        ],
        name: 'unarchive',
        notes: ['Restoring starts no turn; the next message to the Task wakes a fresh session.'],
        positionals: [idPositional],
        run: (args) => runTaskUnarchive(args, defaultDeps()),
        summary: 'Restore an archived Task',
        usage: 'haus task unarchive <id> [--expected-version <n>]',
    },
    {
        examples: ['haus task attach-pr k3mq7xta https://github.com/haus/haus/pull/12'],
        flags: [],
        name: 'attach-pr',
        notes: ['Attach a pull request opened for the Task. Its changes wake the Task.'],
        positionals: [idPositional, '<url>'],
        run: (args) => runTaskAttachPullRequest(args, defaultDeps()),
        summary: 'Attach a GitHub pull request to a Task',
        usage: 'haus task attach-pr <id> <url>',
    },
    TASK_UNFOLLOW_SUBCOMMAND,
];

function defaultDeps() {
    return {
        client: createAgentApiClient(),
        readStdin: readAgentStdin,
        stdinIsTty: Boolean(process.stdin.isTTY),
        write: (text) => process.stdout.write(text),
    } satisfies TaskDeps;
}
