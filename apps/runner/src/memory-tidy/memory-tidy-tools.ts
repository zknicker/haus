import { routeBashCommand } from '../haus/haus-command.ts';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import { shellCommandOf } from '../tools/shell-command.ts';

export function memoryTidyTools(tools: RunTools) {
    const scoped: RunTools = {
        ...tools,
        applyPatch: (toolCallId, input, signal) =>
            input.computer ? refusal(otherComputer) : tools.applyPatch(toolCallId, input, signal),
        async bash(toolCallId, input, signal) {
            const refused = await refuseCommand(input.command, input.computer);
            return refused ?? (await tools.bash(toolCallId, input, signal));
        },
        edit: (toolCallId, input, signal) =>
            input.computer ? refusal(otherComputer) : tools.edit(toolCallId, input, signal),
        execute: () => refusal(noExecute),
        processKill: (toolCallId, input, signal) =>
            input.computer ? refusal(otherComputer) : tools.processKill(toolCallId, input, signal),
        processRead: (toolCallId, input, signal) =>
            input.computer ? refusal(otherComputer) : tools.processRead(toolCallId, input, signal),
        async shell(toolCallId, input, signal) {
            const { script } = shellCommandOf(input.command);
            const refused = await refuseCommand(script, input.computer);
            return refused ?? (await tools.shell(toolCallId, input, signal));
        },
        viewImage: (toolCallId, input, signal) =>
            input.computer ? refusal(otherComputer) : tools.viewImage(toolCallId, input, signal),
    };
    return scoped;
}

async function refuseCommand(script: string, computer: string | undefined) {
    if (computer) {
        return await refusal(otherComputer);
    }
    const route = await routeBashCommand(script);
    if (route.kind === 'haus' && route.argv[0] !== 'drive') {
        return await refusal(onlyDrive);
    }
    return null;
}

function refusal(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return Promise.resolve(outcome);
}

const onlyDrive =
    'A memory tidy posts nothing and changes nothing outside your memory, so `haus drive` is the only haus command it runs.';
const otherComputer =
    'A memory tidy works only in your drive folder on your Machine, so it takes no `computer` target.';
const noExecute = 'A memory tidy works with file commands and your edit tool, not `execute`.';
