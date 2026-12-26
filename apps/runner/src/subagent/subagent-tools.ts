import { routeBashCommand } from '../haus/haus-command.ts';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import { shellCommandOf } from '../tools/shell-command.ts';

const readOnlyHausSubcommands: Readonly<Record<string, ReadonlySet<string>>> = {
    agent: new Set(['list', 'show']),
    attachment: new Set(['view']),
    channel: new Set(['list', 'members']),
    claim: new Set(['list', 'show']),
    computer: new Set(['list']),
    connection: new Set(['list']),
    drive: new Set(['versions', 'view']),
    issue: new Set(['list', 'show']),
    manual: new Set(['get', 'search']),
    message: new Set(['read', 'search']),
    reminder: new Set(['list']),
    repo: new Set(['co-author', 'list']),
    skill: new Set(['get', 'list']),
    task: new Set(['list', 'show']),
    trigger: new Set(['list']),
};

const readOnlyHausTopLevel = new Set(['inbox', 'whoami']);

export function isSubagentHausCommandAllowed(argv: readonly string[]) {
    const [group, subcommand] = argv;
    if (!group || argv.includes('--help') || argv.includes('-h')) {
        return true;
    }
    if (readOnlyHausTopLevel.has(group)) {
        return true;
    }
    const allowed = readOnlyHausSubcommands[group];
    return Boolean(allowed && subcommand && allowed.has(subcommand));
}

export function subagentTools(tools: RunTools) {
    const checkHaus = async (script: string) => {
        const route = await routeBashCommand(script);
        if (route.kind === 'haus' && !isSubagentHausCommandAllowed(route.argv)) {
            return refusal(
                'A subagent can run only read-only `haus` commands. Return your findings to your parent agent instead of messaging chats or mutating Haus state.'
            );
        }
        return null;
    };
    const scoped: RunTools = {
        ...tools,
        async bash(toolCallId, input, signal) {
            const blocked = await checkHaus(input.command);
            return blocked ?? (await tools.bash(toolCallId, input, signal));
        },
        settle: () =>
            Promise.resolve({
                sendCount: 0,
                sends: [],
                servedAutomationIds: [],
                visibleMessages: [],
            }),
        async shell(toolCallId, input, signal) {
            const { script } = shellCommandOf(input.command);
            const blocked = await checkHaus(script);
            return blocked ?? (await tools.shell(toolCallId, input, signal));
        },
        subagent: () =>
            Promise.resolve(
                refusal(
                    'A subagent cannot start another subagent. Finish the job directly and return your answer.'
                )
            ),
    };
    return scoped;
}

function refusal(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return outcome;
}
