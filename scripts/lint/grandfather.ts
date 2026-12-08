import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Grandfathered } from './grandfathered-overrides.mts';

const usage = `Usage: bun scripts/lint/grandfather.ts [--check | --adopt <rule>...]

  (no flag)       Lower each per-file count to the file's current violations and drop clean files.
  --adopt <rule>  Record every current violation of <rule> as per-file counts. Use it once, when
                  the rule lands; afterwards the counts only fall.
  --check         Lint the repo. Fail when a file breaks a rule more often than its count allows,
                  or when a count is higher than the file's violations.`;

const root = join(import.meta.dir, '..', '..');
const listPath = join(import.meta.dir, 'grandfathered.json');
const complexityRule = 'complexity';
const complexityMessage = /has a complexity of (\d+)/u;

const args = process.argv.slice(2);
const current: Grandfathered = await Bun.file(listPath).json();

if (args.length === 1 && args[0] === '--check') {
    process.exitCode = check();
} else {
    regenerate(readAdopted(args));
}

function check() {
    const found = countByRule(lint({}));
    const failures: string[] = [];
    const stale: string[] = [];
    for (const [rule, files] of found) {
        for (const [file, diagnostics] of files) {
            const allowed = current.allowances[rule]?.[file] ?? 0;
            if (diagnostics.length > allowed) {
                failures.push(overLimit(rule, file, diagnostics, allowed));
            }
        }
    }
    for (const [rule, counts] of Object.entries(current.allowances)) {
        for (const [file, allowed] of Object.entries(counts)) {
            const count = found.get(rule)?.get(file)?.length ?? 0;
            if (count < allowed) {
                stale.push(`${file}: ${rule} allows ${allowed}, the file has ${count}.`);
            }
        }
    }
    if (stale.length > 0) {
        failures.push(
            [
                'Grandfathered counts are higher than the violations left. Lower them with',
                '`bun scripts/lint/grandfather.ts` so a fixed violation cannot come back:',
                ...stale,
            ].join('\n')
        );
    }
    if (failures.length > 0) {
        console.error(failures.join('\n\n'));
        return 1;
    }
    console.log(`Lint passed. ${summary(current)}`);
    return 0;
}

function overLimit(rule: string, file: string, diagnostics: Diagnostic[], allowed: number) {
    const heading =
        allowed === 0
            ? `${file}: ${rule}`
            : `${file}: ${diagnostics.length} ${rule} violations where ${allowed} are grandfathered. Fix the new ones; the list below has all of them.`;
    return [
        heading,
        ...diagnostics.map((diagnostic) => `  ${location(diagnostic)} ${diagnostic.message}`),
    ].join('\n');
}

function regenerate(adopted: Set<string>) {
    const found = countByRule(lint({ HAUS_LINT_GRANDFATHER: 'off' }));
    const next: Grandfathered = {
        allowances: nextAllowances(found, adopted),
        complexity: nextComplexity(found.get(complexityRule), adopted.has(complexityRule)),
    };
    writeFileSync(listPath, `${JSON.stringify(next, null, 4)}\n`);
    Bun.spawnSync(['bun', 'x', 'oxfmt', listPath], { cwd: root, stderr: 'inherit' });
    console.log(`Before: ${summary(current)}`);
    console.log(`After: ${summary(next)}`);
}

function nextAllowances(found: Map<string, Map<string, Diagnostic[]>>, adopted: Set<string>) {
    const allowances: Grandfathered['allowances'] = {};
    const rules = new Set([...Object.keys(current.allowances), ...adopted]);
    rules.delete(complexityRule);
    for (const rule of [...rules].sort()) {
        const kept: Record<string, number> = {};
        const files = [...(found.get(rule) ?? [])].sort(([a], [b]) => a.localeCompare(b));
        for (const [file, diagnostics] of files) {
            const previous = current.allowances[rule]?.[file];
            if (previous !== undefined || adopted.has(rule)) {
                kept[file] = Math.min(diagnostics.length, previous ?? diagnostics.length);
            }
        }
        if (Object.keys(kept).length > 0) {
            allowances[rule] = kept;
        }
    }
    return allowances;
}

function nextComplexity(found: Map<string, Diagnostic[]> | undefined, adopt: boolean) {
    const complexity: Grandfathered['complexity'] = {};
    const files = [...(found ?? [])].sort(([a], [b]) => a.localeCompare(b));
    for (const [file, diagnostics] of files) {
        const ceiling = Math.max(
            ...diagnostics.map(({ message }) => Number(complexityMessage.exec(message)?.[1]))
        );
        const previous = current.complexity[file];
        if (previous !== undefined || adopt) {
            complexity[file] = Math.min(ceiling, previous ?? ceiling);
        }
    }
    return complexity;
}

function summary(list: Grandfathered) {
    const counts = Object.values(list.allowances).flatMap((files) => Object.values(files));
    const total = counts.reduce((sum, count) => sum + count, 0);
    const rules = Object.keys(list.allowances).length;
    const ceilings = Object.keys(list.complexity).length;
    return `${total} grandfathered violations in ${counts.length} file entries across ${rules} rules; ${ceilings} complexity ceilings.`;
}

interface Diagnostic {
    code: string;
    filename: string;
    labels: { span: { line: number; column: number } }[];
    message: string;
}

function lint(env: Record<string, string>) {
    const run = Bun.spawnSync(['bun', 'x', 'oxlint', '--format', 'json', '.'], {
        cwd: root,
        env: { ...process.env, ...env },
        stderr: 'inherit',
    });
    if (run.exitCode !== 0 && run.exitCode !== 1) {
        throw new Error(`Oxlint exited with ${run.exitCode}.`);
    }
    const output: { diagnostics: Diagnostic[] } = JSON.parse(run.stdout.toString());
    return output.diagnostics;
}

function countByRule(diagnostics: Diagnostic[]) {
    const found = new Map<string, Map<string, Diagnostic[]>>();
    for (const diagnostic of diagnostics) {
        const rule = ruleName(diagnostic.code);
        const files = found.get(rule) ?? new Map<string, Diagnostic[]>();
        files.set(diagnostic.filename, [...(files.get(diagnostic.filename) ?? []), diagnostic]);
        found.set(rule, files);
    }
    return found;
}

function location({ filename, labels }: Diagnostic) {
    const span = labels[0]?.span;
    return span ? `${filename}:${span.line}:${span.column}` : filename;
}

function ruleName(code: string) {
    const match = /^([\w-]+)\((.+)\)$/u.exec(code);
    if (!match) {
        throw new Error(`Unexpected Oxlint rule code: ${code}`);
    }
    const [, plugin, rule] = match;
    if (plugin === 'eslint') {
        return rule;
    }
    return `${plugin === 'react-hooks' ? 'react' : plugin}/${rule}`;
}

function readAdopted(flags: string[]) {
    const adopted = new Set<string>();
    for (let index = 0; index < flags.length; index += 2) {
        const [flag, rule] = [flags[index], flags[index + 1]];
        if (flag !== '--adopt' || !rule) {
            console.error(usage);
            process.exit(2);
        }
        adopted.add(rule);
    }
    return adopted;
}
