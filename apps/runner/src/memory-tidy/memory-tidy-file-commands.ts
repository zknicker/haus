export function fileCommandPaths(words: readonly string[]) {
    const [program, ...args] = words;
    const command = program ? fileCommands.get(program) : undefined;
    if (!command) {
        return null;
    }
    const paths: string[] = [];
    const positional: string[] = [];
    let patterns = command.patterns;
    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index] ?? '';
        if (arg === '--') {
            positional.push(...args.slice(index + 1));
            break;
        }
        if (arg === '-' || !arg.startsWith('-')) {
            positional.push(arg);
        } else if (!(command.counts && /^-\d+$/u.test(arg))) {
            const option = readOption(command.options, arg, args[index + 1]);
            if (!option) {
                return null;
            }
            index += option.consumed;
            if (option.kind === 'path') {
                paths.push(option.value);
            } else if (option.kind === 'pattern') {
                patterns = 0;
            }
        }
    }
    return [...paths, ...positional.slice(patterns)];
}

type OptionKind = 'flag' | 'path' | 'pattern' | 'text';

interface FileCommandSpec {
    readonly counts?: boolean;
    readonly options: Partial<Record<OptionKind, string>>;
    readonly patterns?: number;
}

const counted = {
    counts: true,
    options: { flag: '-q -v --quiet --silent --verbose', text: '-c -n --bytes --lines' },
};

const grepFlags =
    '-c -F -H -i -l -L -n -o -s -v -w -x --count --files-with-matches --files-without-match --fixed-strings --ignore-case --invert-match --line-number --no-filename --only-matching --with-filename --word-regexp';

const specs = {
    cat: {
        options: {
            flag: '-A -b -e -E -n -s -t -T -u -v --number --number-nonblank --show-all --show-ends --show-nonprinting --show-tabs --squeeze-blank',
        },
    },
    cp: {
        options: {
            flag: '-a -f -i -n -p -r -R -T -v --archive --force --interactive --no-clobber --no-target-directory --recursive --verbose',
            path: '-t --target-directory',
        },
    },
    diff: {
        options: {
            flag: '-a -b -B -c -i -N -q -r -s -u -w -y --brief --ignore-all-space --ignore-case --new-file --recursive --report-identical-files --side-by-side --text',
            text: '-U -x --exclude',
        },
    },
    grep: {
        options: {
            flag: `${grepFlags} -E -h -q -r -R --extended-regexp --quiet --recursive`,
            pattern: '-e --regexp',
            text: '-A -B -C -m --after-context --before-context --context --exclude --exclude-dir --include --max-count',
        },
        patterns: 1,
    },
    head: counted,
    ls: {
        options: {
            flag: '-1 -a -A -d -F -h -l -r -R -S -t --all --almost-all --directory --human-readable --recursive --reverse',
        },
    },
    mkdir: { options: { flag: '-p -v --parents --verbose', text: '-m --mode' } },
    mv: {
        options: {
            flag: '-f -i -n -T -v --force --interactive --no-clobber --no-target-directory --verbose',
            path: '-t --target-directory',
        },
    },
    rg: {
        options: {
            flag: `${grepFlags} -I -N -S -u --case-sensitive --heading --hidden --no-heading --no-ignore --no-line-number --smart-case`,
            pattern: '-e --regexp',
            text: '-A -B -C -d -g -m -t -T --after-context --before-context --context --glob --max-count --max-depth --type --type-not',
        },
        patterns: 1,
    },
    rm: { options: { flag: '-d -f -i -r -R -v --dir --force --recursive --verbose' } },
    rmdir: { options: { flag: '-p -v --parents --verbose' } },
    tail: counted,
    touch: {
        options: { flag: '-a -c -m --no-create', path: '-r --reference', text: '-d -t --date' },
    },
    wc: { options: { flag: '-c -l -L -m -w --bytes --chars --lines --max-line-length --words' } },
} satisfies Record<string, FileCommandSpec>;

const fileCommands = new Map(
    Object.entries(specs).map(([name, spec]) => [name, fileCommand(spec)] as const)
);

function fileCommand(spec: FileCommandSpec) {
    const options = new Map<string, OptionKind>();
    for (const [kind, names] of Object.entries(spec.options)) {
        for (const name of names.split(' ')) {
            options.set(name, kind as OptionKind);
        }
    }
    return { counts: spec.counts ?? false, options, patterns: spec.patterns ?? 0 };
}

function readOption(
    options: ReadonlyMap<string, OptionKind>,
    arg: string,
    next: string | undefined
) {
    if (arg.startsWith('--')) {
        const equals = arg.indexOf('=');
        const name = equals === -1 ? arg : arg.slice(0, equals);
        const inline = equals === -1 ? undefined : arg.slice(equals + 1);
        const kind = options.get(name);
        if (kind === 'flag' && inline === undefined) {
            return { consumed: 0, kind, value: '' };
        }
        return kind === undefined || kind === 'flag' ? null : optionValue(kind, inline, next);
    }
    for (let at = 1; at < arg.length; at += 1) {
        const kind = options.get(`-${arg[at]}`);
        if (kind === undefined) {
            return null;
        }
        if (kind !== 'flag') {
            return optionValue(kind, arg.slice(at + 1) || undefined, next);
        }
    }
    return { consumed: 0, kind: 'flag' as const, value: '' };
}

function optionValue(kind: OptionKind, inline: string | undefined, next: string | undefined) {
    if (inline !== undefined) {
        return { consumed: 0, kind, value: inline };
    }
    return next === undefined ? null : { consumed: 1, kind, value: next };
}
