import {
    isShellSetupCommand,
    parseShellScript,
    type ShellCommand,
    unwrapShellCommand,
} from '@haus/api';
import { readHausVerb } from './turn-trace-haus-command.ts';
import { basenameOf } from './turn-trace-path.ts';
import type { TraceTense } from './turn-trace-tense.ts';

export interface ShellLabel {
    readonly detail: string | null;
    readonly extraCommands: number;
    readonly lines: number;
    readonly past: string;
    readonly present: string;
}

const labelMaxChars = 80;

const controlLead = /^(?:if|while|until|for|case|select|!)\s/u;

const minorPrograms = new Set(['chmod', 'ls', 'mkdir', 'pwd', 'rm', 'touch', 'which']);
const runnerCommand =
    /^(?:(?:npm|pnpm|yarn|bun)\s+(?:test|run|build|install|ci|x)\b|(?:npx|bunx|pytest|vitest|jest|tsc|cargo|go|make|gradle|mvn|swift|xcodebuild|uv|deno)\b)/u;

export function formatShellLabel(command: string, tense: TraceTense = 'past') {
    return readShellLabel(command)[tense];
}

export function readShellLabel(command: string, description: string | null = null) {
    const script = parseShellScript(unwrapShellCommand(command));
    const heads = script.commands.filter((entry) => !entry.piped);
    const meaningful = heads.filter((entry) => !isShellSetupCommand(entry));
    const haus = meaningful.filter((entry) => entry.program === 'haus');
    const base = { detail: null, extraCommands: 0, lines: script.lines };

    if (heads.length === 0) {
        return {
            ...base,
            past: 'Ran a command',
            present: 'Running a command',
        } satisfies ShellLabel;
    }
    if (haus.length > 0 && haus.length === meaningful.length) {
        return { ...base, ...readHausLabel(haus) } satisfies ShellLabel;
    }
    if (description) {
        const told = clampLabel(description.replace(/\s+/gu, ' '));
        return {
            ...base,
            extraCommands: Math.max(0, meaningful.length - 1),
            past: told,
            present: told,
        } satisfies ShellLabel;
    }
    const stdinScript = script.hasHeredoc
        ? meaningful.find((entry) => readStdinLanguage(entry) !== null)
        : undefined;
    if (stdinScript) {
        const language = readStdinLanguage(stdinScript) ?? 'a script';
        const others = meaningful.filter(
            (entry) => entry !== stdinScript && entry.program !== 'haus'
        );
        return {
            ...base,
            detail: readHeredocLine(command, stdinScript.program),
            extraCommands: others.length,
            past: `Ran ${language}`,
            present: `Running ${language}`,
        } satisfies ShellLabel;
    }
    if (
        script.lines === 1 &&
        !script.hasHeredoc &&
        haus.length === 0 &&
        heads[0] === meaningful[0] &&
        !controlLead.test(readFirstLine(command))
    ) {
        const idiom = heads[0] ? readIdiom(script.commands, heads[0]) : null;
        if (idiom) {
            return { ...base, past: idiom[0], present: idiom[1] } satisfies ShellLabel;
        }
        const typed = clampLabel(
            script.commands.length === 1 ? (heads[0]?.text ?? '') : readFirstLine(command)
        );
        return { ...base, past: `Ran ${typed}`, present: `Running ${typed}` } satisfies ShellLabel;
    }
    return {
        ...base,
        ...readCompoundLabel(
            meaningful.filter((entry) => entry.program !== 'haus'),
            (entry) => readIdiom(script.commands, entry)
        ),
    } satisfies ShellLabel;
}

function readStdinLanguage(command: ShellCommand) {
    const language = interpreterLanguages[command.program.replace(/[\d.]+$/u, '')];
    const args = command.text.split(' ').slice(1);
    return language && args.every((arg) => arg.startsWith('-')) ? language : null;
}

const interpreterLanguages: Readonly<Record<string, string>> = {
    bash: 'a shell script',
    node: 'a Node script',
    perl: 'a Perl script',
    php: 'a PHP script',
    python: 'a Python script',
    ruby: 'a Ruby script',
    sh: 'a shell script',
    zsh: 'a shell script',
};

function readHeredocLine(command: string, program: string) {
    const lines = unwrapShellCommand(command).split('\n');
    const opener = lines.findIndex(
        (line) => line.includes(program) && /<<-?\s*['"]?[A-Za-z_]/u.test(line)
    );
    const body = opener === -1 ? [] : lines.slice(opener + 1);
    const line = body
        .map((entry) => entry.trim())
        .find((entry) => entry.length > 0 && !scriptPreamble.test(entry));
    return line ? clampLabel(line) : null;
}

const scriptPreamble =
    /^(?:#|\/\/|import\s|from\s+\S+\s+import\s|['"]use strict['"]|(?:const|let|var)\s+\w+\s*=\s*require\(|require\s|use\s+(?:strict|warnings)\b)/u;

function readHausLabel(commands: readonly ShellCommand[]) {
    const verbs = commands
        .filter((entry) => !isHelp(entry))
        .map((entry) => readHausVerb(entry.text));
    const extraCommands = commands.length - 1;
    if (verbs.length === 0) {
        return { extraCommands, past: 'Read haus help', present: 'Reading haus help' };
    }
    const [first] = verbs;
    if (Array.isArray(first)) {
        return { extraCommands, past: first[0], present: first[1] };
    }
    const typed = clampLabel(commands.find((entry) => !isHelp(entry))?.text ?? 'haus');
    return { extraCommands, past: `Ran ${typed}`, present: `Running ${typed}` };
}

function readCompoundLabel(
    commands: readonly ShellCommand[],
    describe: (command: ShellCommand) => readonly [string, string] | null
) {
    const writes = commands.filter((entry) => entry.writes !== null);
    const others = commands.filter((entry) => entry.writes === null);
    const best = others.reduce<ShellCommand | null>(
        (winner, entry) => (winner && weigh(winner) >= weigh(entry) ? winner : entry),
        null
    );
    const extraCommands = Math.max(0, others.length - 1);
    const wrote =
        writes.length === 1 ? basenameOf(writes[0]?.writes ?? '') : `${writes.length} files`;
    const idiom = best ? describe(best) : null;
    const ran = best ? clampLabel(best.text) : null;

    if (writes.length > 0 && ran) {
        return {
            extraCommands,
            past: `Wrote ${wrote}, ${idiom ? lowerFirst(idiom[0]) : `ran ${ran}`}`,
            present: `Writing ${wrote}, ${idiom ? lowerFirst(idiom[1]) : `running ${ran}`}`,
        };
    }
    if (writes.length > 0) {
        return { extraCommands: 0, past: `Wrote ${wrote}`, present: `Writing ${wrote}` };
    }
    if (idiom) {
        return { extraCommands, past: idiom[0], present: idiom[1] };
    }
    if (ran) {
        return { extraCommands, past: `Ran ${ran}`, present: `Running ${ran}` };
    }
    return { extraCommands: 0, past: 'Ran a script', present: 'Running a script' };
}

function readIdiom(commands: readonly ShellCommand[], head: ShellCommand) {
    const filter = commands[commands.indexOf(head) + 1];
    if (!(head.program === 'find' && filter?.piped && /^wc\s+-l$/u.test(filter.text))) {
        return null;
    }
    const root = head.text.split(' ')[1];
    const place =
        root && !root.startsWith('-') && root !== '.' ? ` in ${root.replace(/\/$/u, '')}` : '';
    return [`Counted files${place}`, `Counting files${place}`] satisfies
        | readonly [string, string]
        | null;
}

function lowerFirst(value: string) {
    return value.charAt(0).toLowerCase() + value.slice(1);
}

function weigh(command: ShellCommand) {
    if (runnerCommand.test(command.text)) {
        return 3;
    }
    return minorPrograms.has(command.program) ? 1 : 2;
}

function isHelp(command: ShellCommand) {
    const words = command.text.split(' ');
    return words.includes('--help') || words.includes('-h') || words[1] === 'help';
}

function readFirstLine(command: string) {
    const line = unwrapShellCommand(command)
        .split('\n')
        .find((entry) => entry.trim().length > 0);
    return (line ?? '').replace(/\s+/gu, ' ').trim();
}

function clampLabel(summary: string) {
    return summary.length > labelMaxChars
        ? `${summary.slice(0, labelMaxChars - 1).trimEnd()}…`
        : summary;
}
