import {
    agentProcessIdSchema,
    type InvocationOperation,
    invocationOperationSchema,
    invocationTimeoutMs,
    patchCommandSchema,
} from '@haus/api';
import type { RunDispatches } from '../dispatch/dispatch-id.ts';
import { createRunDispatches } from '../dispatch/dispatch-id.ts';
import type { DispatchLedger } from '../dispatch/ledger.ts';
import { runHausCommand } from '../haus/haus-cli.ts';
import { routeBashCommand } from '../haus/haus-command.ts';
import { startHausProxy } from '../haus/haus-proxy.ts';
import { createTaskTextPosts } from '../haus/task-text-posts.ts';
import { createInvocationClient } from '../invocations/invocation-client.ts';
import type { InvocationClock } from '../invocations/invocation-clock.ts';
import { invocationToolOutcome } from '../invocations/invocation-text.ts';
import type { RunAuthority, RunnerLink, RunTools, ToolOutcome } from '../run-context.ts';
import { editorCommandOf, refusedInput } from './editor-command.ts';
import { runExecute } from './execute-tool.ts';
import { createMcpClient } from './mcp-client.ts';
import { editOutcome } from './pdf-view.ts';
import { shellCommandOf } from './shell-command.ts';

export type RunToolset = ReturnType<typeof createRunTools>;

export function createRunTools(input: {
    authority: RunAuthority;
    invocationClock: InvocationClock;
    ledger: DispatchLedger;
    link: RunnerLink;
    sessionGeneration: number;
}) {
    const { authority } = input;
    const dispatches: RunDispatches = createRunDispatches({
        agentId: authority.agentId,
        ledger: input.ledger,
        runId: authority.runId,
    });
    const invocations = createInvocationClient({
        agentId: authority.agentId,
        authority,
        clock: input.invocationClock,
        dispatches,
        link: input.link,
        sessionGeneration: input.sessionGeneration,
    });
    const taskText = createTaskTextPosts({ authority });
    const proxy = startHausProxy({ authority, dispatches, taskText });
    const mcp = createMcpClient(authority);
    const runCommand = async (
        toolCallId: string,
        command: {
            background?: boolean;
            computer?: string;
            cwd?: string;
            machine: string;
            script: string;
            timeoutMs?: number;
        },
        signal: AbortSignal
    ) => {
        const route = await routeBashCommand(command.script);
        if (command.background && route.kind !== 'machine') {
            return hausNotBackground;
        }
        if (route.kind === 'haus') {
            return await runHausCommand({
                argv: route.argv,
                authority,
                computer: command.computer,
                cwd: command.cwd,
                invocations,
                proxy,
                signal,
                stdin: route.stdin,
                timeoutMs: Math.min(
                    command.timeoutMs ?? invocationTimeoutMs.default,
                    invocationTimeoutMs.max
                ),
                toolCallId,
            });
        }
        if (route.kind === 'haus-not-alone') {
            return hausNotAlone;
        }
        return invocationToolOutcome(
            await invocations.invoke(
                toolCallId,
                {
                    ...(command.background ? { background: true as const } : {}),
                    command: command.machine,
                    cwd: command.cwd,
                    kind: 'bash',
                },
                { computer: command.computer, requestedTimeoutMs: command.timeoutMs, signal }
            )
        );
    };
    const processCall = async (
        toolCallId: string,
        call: { computer?: string; processId: string },
        signal: AbortSignal,
        operation: (processId: string) => InvocationOperation
    ) => {
        const processId = agentProcessIdSchema.safeParse(call.processId);
        if (!processId.success) {
            return unknownProcess(call.processId);
        }
        return invocationToolOutcome(
            await invocations.invoke(toolCallId, operation(processId.data), {
                computer: call.computer,
                signal,
            })
        );
    };
    const tools: RunTools = {
        async applyPatch(toolCallId, patch, signal) {
            const parsed = patchCommandSchema.safeParse({
                command: 'apply_patch',
                input: patch.input,
            });
            if (!parsed.success) {
                return refusedInput('apply_patch', parsed.error);
            }
            return invocationToolOutcome(
                await invocations.invoke(
                    toolCallId,
                    { edit: parsed.data, kind: 'edit' },
                    { computer: patch.computer, signal }
                )
            );
        },
        bash(toolCallId, bash, signal) {
            return runCommand(
                toolCallId,
                {
                    background: bash.background,
                    computer: bash.computer,
                    machine: bash.command,
                    script: bash.command,
                    timeoutMs: bash.timeout,
                },
                signal
            );
        },
        async browser(toolCallId, browser, signal) {
            const parsed = invocationOperationSchema.safeParse({
                args: browser.args,
                kind: 'browser',
            });
            if (!parsed.success) {
                return refusedInput('browser', parsed.error);
            }
            return invocationToolOutcome(
                await invocations.invoke(toolCallId, parsed.data, {
                    computer: browser.computer,
                    ...(browser.args[0] === 'handoff'
                        ? { requestedTimeoutMs: invocationTimeoutMs.max }
                        : {}),
                    signal,
                })
            );
        },
        async desktop(toolCallId, desktop, signal) {
            const parsed = invocationOperationSchema.safeParse({
                args: desktop.args,
                kind: 'desktop',
            });
            if (!parsed.success) {
                return refusedInput('desktop', parsed.error);
            }
            return invocationToolOutcome(
                await invocations.invoke(toolCallId, parsed.data, {
                    computer: desktop.computer,
                    ...(desktop.args[0] === 'handoff'
                        ? { requestedTimeoutMs: invocationTimeoutMs.max }
                        : {}),
                    signal,
                })
            );
        },
        async edit(toolCallId, edit, signal) {
            const command = editorCommandOf(edit);
            if (command.kind === 'refused') {
                return command.outcome;
            }
            return await editOutcome(
                await invocations.invoke(
                    toolCallId,
                    { edit: command.command, kind: 'edit' },
                    { computer: edit.computer, signal }
                ),
                command.command,
                signal
            );
        },
        async execute(toolCallId, execute, signal) {
            return await runExecute({
                code: execute.code,
                dispatches,
                mcp,
                signal,
                toolCallId,
            });
        },
        processKill(toolCallId, kill, signal) {
            return processCall(toolCallId, kill, signal, (processId) => ({
                kind: 'process-kill',
                processId,
            }));
        },
        processRead(toolCallId, read, signal) {
            return processCall(toolCallId, read, signal, (processId) => ({
                afterSeq: Math.max(0, Math.trunc(read.afterSeq)),
                kind: 'process-read',
                processId,
            }));
        },
        postText: taskText.post,
        async settle() {
            const visibility = proxy.visibility();
            proxy.close();
            const posts = taskText.sends();
            return {
                ...visibility,
                sendCount: visibility.sendCount + posts.length,
                sends: [...visibility.sends, ...posts].sort((a, b) => a.atMs - b.atMs),
            };
        },
        shell(toolCallId, shell, signal) {
            const { command, script } = shellCommandOf(shell.command);
            return runCommand(
                toolCallId,
                {
                    background: shell.background,
                    computer: shell.computer,
                    cwd: shell.workdir,
                    machine: command,
                    script,
                    timeoutMs: shell.timeout_ms,
                },
                signal
            );
        },
        subagent: () =>
            Promise.resolve({
                content: [{ text: 'Subagent execution is not active for this run.', type: 'text' }],
                isError: true,
            } satisfies ToolOutcome),
        async viewImage(toolCallId, view, signal) {
            return invocationToolOutcome(
                await invocations.invoke(
                    toolCallId,
                    { kind: 'view-image', path: view.path },
                    { computer: view.computer, signal }
                )
            );
        },
    };
    return {
        cancelOpen: invocations.cancelOpen,
        receive: invocations.receive,
        requestOpenAgain: invocations.requestOpenAgain,
        started: invocations.started,
        tools,
    };
}

const hausNotAlone = {
    content: [
        {
            text: [
                'Error: haus must run as its own command, not inside a pipeline, list, substitution, or redirection, and with literal arguments.',
                'Code: HAUS_NOT_ALONE',
                'Next action: run `haus` as its own command. Give it text on stdin with a quoted heredoc or <<< "text".',
            ].join('\n'),
            type: 'text',
        },
    ],
    isError: true,
} satisfies ToolOutcome;

const hausNotBackground = {
    content: [{ text: 'Error: a `haus` command cannot run in the background.', type: 'text' }],
    isError: true,
} satisfies ToolOutcome;

function unknownProcess(processId: string) {
    return {
        content: [{ text: `Error: ${processId} is not a background process id.`, type: 'text' }],
        isError: true,
    } satisfies ToolOutcome;
}
