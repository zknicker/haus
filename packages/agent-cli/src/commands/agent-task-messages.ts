import { taskDeliveryModes } from '@haus/api';
import * as z from 'zod';
import { createAgentApiClient } from '../agent-api-client.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import { readAgentStdin } from '../stdin.ts';
import type { SubCommand } from '../subcommand.ts';
import { positionalTask } from './agent-task-actions.ts';
import { describeTask, type TaskDeps, taskRowSchema } from './agent-task-view.ts';

const sendResponseSchema = z.looseObject({ task: taskRowSchema });

export const TASK_SEND_SUBCOMMAND: SubCommand = {
    examples: [
        'haus task send k3mq7xta <<< "Keep the old column names."',
        'haus task send k3mq7xta --delivery interrupt <<< "Stop: the key is still live."',
    ],
    flags: [
        {
            description:
                'steer (default) at its next tool boundary, interrupt now, or queue for its next turn',
            name: '--delivery',
            valueName: '<steer|interrupt|queue>',
        },
        {
            description:
                'This message is the finished answer to what someone asked you in the Task',
            name: '--done',
        },
    ],
    name: 'send',
    notes: [
        'Posts stdin in your crew Task’s chat as you and wakes it, bringing back an archived one.',
        'Its Captain, its parent Task or a Captain @mentioned in it may send; anyone else is refused TASK_SEND_NOT_CAPTAIN.',
    ],
    positionals: ['<id>'],
    run: (args) => runTaskSend(args, defaultDeps()),
    summary: 'Message a crew Task and wake it',
    usage: 'haus task send <id> [--delivery steer|interrupt|queue] [--done] < body',
};

export async function runTaskSend(args: ParsedArgs, deps: TaskDeps) {
    const delivery = args.values['--delivery'] ?? 'steer';
    if (!(taskDeliveryModes as readonly string[]).includes(delivery)) {
        throw new AgentCliError('INVALID_ARG', '--delivery is steer, interrupt or queue.');
    }
    const body = (await deps.readStdin()).trim();
    if (!body) {
        throw new AgentCliError('INVALID_ARG', 'Give the message on stdin.', {
            nextAction: 'haus task send k3mq7xta <<< "Keep the old column names."',
        });
    }
    const { task } = await deps.client.request('/api/agent/tasks/send', sendResponseSchema, {
        body: {
            body,
            delivery,
            done: Boolean(args.flags['--done']),
            task: positionalTask(args),
        },
        method: 'POST',
    });
    deps.write(`Sent to ${describeTask(task)} (${delivery}). It answers in its own chat.\n`);
    return 0;
}

function defaultDeps() {
    const deps: TaskDeps = {
        client: createAgentApiClient(),
        readStdin: readAgentStdin,
        stdinIsTty: Boolean(process.stdin.isTTY),
        write: (text) => process.stdout.write(text),
    };
    return deps;
}
