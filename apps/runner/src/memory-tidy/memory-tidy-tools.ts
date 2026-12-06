import { routeBashCommand } from '../haus/haus-command.ts';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import { shellCommandOf } from '../tools/shell-command.ts';
import {
    commandInsideFolder,
    insideFolder,
    memoryFolder,
    ownDrivePath,
    patchPaths,
} from './memory-tidy-scope.ts';

export function memoryTidyTools(tools: RunTools, handle: string) {
    const folder = memoryFolder(handle);
    const inside = (path: string) => insideFolder(folder, '.', path);
    const refusals = tidyRefusals(folder);
    const command = async (script: string, base: string, computer: string | undefined) => {
        if (computer) {
            return refusals.computer;
        }
        const route = await routeBashCommand(script);
        if (route.kind === 'haus') {
            return driveReadAllowed(handle, route.argv) ? null : refusals.haus;
        }
        return route.kind === 'machine' && (await commandInsideFolder(script, { base, folder }))
            ? null
            : refusals.command;
    };
    const scoped: RunTools = {
        ...tools,
        applyPatch: (toolCallId, input, signal) =>
            input.computer || !patchPaths(input.input).every(inside)
                ? refusal(refusals.path)
                : tools.applyPatch(toolCallId, input, signal),
        async bash(toolCallId, input, signal) {
            const refused = input.background
                ? refusals.command
                : await command(input.command, '.', input.computer);
            return refused ? await refusal(refused) : await tools.bash(toolCallId, input, signal);
        },
        browser: () => refusal(refusals.command),
        desktop: () => refusal(refusals.command),
        edit: (toolCallId, input, signal) =>
            input.computer || !inside(input.path)
                ? refusal(refusals.path)
                : tools.edit(toolCallId, input, signal),
        execute: () => refusal(refusals.command),
        processKill: () => refusal(refusals.command),
        processRead: () => refusal(refusals.command),
        subagent: () => refusal(refusals.command),
        async shell(toolCallId, input, signal) {
            const { script } = shellCommandOf(input.command);
            const refused = input.background
                ? refusals.command
                : await command(script, input.workdir ?? '.', input.computer);
            return refused ? await refusal(refused) : await tools.shell(toolCallId, input, signal);
        },
        viewImage: (toolCallId, input, signal) =>
            input.computer || !inside(input.path)
                ? refusal(refusals.path)
                : tools.viewImage(toolCallId, input, signal),
    };
    return scoped;
}

export function driveReadAllowed(handle: string, argv: readonly string[]) {
    const [group, subcommand, ...rest] = argv;
    if (group !== 'drive' || !(subcommand === 'view' || subcommand === 'versions')) {
        return false;
    }
    const targets: string[] = [];
    for (let index = 0; index < rest.length; index += 1) {
        const arg = rest[index] ?? '';
        if (driveValueFlags.has(arg)) {
            index += 1;
        } else if (arg.startsWith('-')) {
            if (![...driveValueFlags].some((flag) => arg.startsWith(`${flag}=`))) {
                return false;
            }
        } else {
            targets.push(arg);
        }
    }
    return targets.length === 1 && targets.every((target) => ownDrivePath(handle, target));
}

const driveValueFlags = new Set(['--offset', '--revision-id']);

function tidyRefusals(folder: string) {
    return {
        command: `A memory tidy runs only file commands (ls, cat, rg, mv, rm and the like) with their common options, on paths under ${folder}/, with no redirects or substitutions. Options that name a path, such as -t, must point under ${folder}/ too.`,
        computer: `A memory tidy works only in ${folder}/ on your Machine, so it takes no \`computer\` target.`,
        haus: `A memory tidy posts nothing and shares nothing; its only haus commands are \`haus drive view\` and \`haus drive versions\` on your own agents/ area.`,
        path: `A memory tidy edits only files under ${folder}/.`,
    };
}

function refusal(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return Promise.resolve(outcome);
}
