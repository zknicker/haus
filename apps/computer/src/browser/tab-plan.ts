import * as z from 'zod';
const blockedCommands = new Set([
    'auth',
    'close',
    'cloud',
    'config',
    'connect',
    'daemon',
    'doctor',
    'exit',
    'init',
    'install',
    'kill',
    'login',
    'logout',
    'mcp',
    'profile',
    'profiles',
    'quit',
    'serve',
    'server',
    'session',
    'sessions',
    'setup',
    'state',
    'stop',
    'uninstall',
    'update',
    'upgrade',
]);

const connectionFlags =
    /^--(?:cdp|profile|session|session-name|namespace|executable-path|auto-connect|provider|config|engine|extension|extensions|headed|proxy|args|state|restore|restore-save)(?:=|$)/u;

export interface PlannedBrowserInvocation {
    readonly nextTabs: readonly string[];
    readonly preambleArgs: readonly string[] | null;
    readonly runArgs: readonly string[];
}

export function validateBrowserCommand(args: readonly string[]) {
    const verb = args[0]?.trim() ?? '';
    if (
        verb.length === 0 ||
        verb.startsWith('-') ||
        blockedCommands.has(verb.toLowerCase()) ||
        args.some(
            (arg) =>
                connectionFlags.test(arg) ||
                arg === '--all' ||
                arg === '-p' ||
                arg.startsWith('-p=')
        )
    ) {
        throw new Error(
            'Use a browser page command. Connection overrides and browser-wide lifecycle commands are not allowed.'
        );
    }
}

export function planBrowserInvocation(
    args: readonly string[],
    identity: { label: string },
    tabs: readonly string[],
    live: readonly z.infer<typeof tabSchema>[]
) {
    const [verb, sub, ref] = args;
    const current = tabs.at(-1);
    const direct = (runArgs: readonly string[], nextTabs = tabs) =>
        ({
            runArgs,
            nextTabs,
            preambleArgs: null,
        }) satisfies PlannedBrowserInvocation;
    if (verb === 'tab' && (!sub || sub === 'list')) {
        return direct(['tab', 'list']);
    }
    if (verb === 'tab' && sub !== 'new') {
        const closing = sub === 'close';
        const requested = closing ? (ref ?? current) : sub;
        const target = live.find((tab) => tab.tabId === requested)?.label ?? requested;
        if (!target || !tabs.includes(target)) {
            throw new Error('Choose a tab label opened by this Agent or open a new tab.');
        }
        const others = tabs.filter((label) => label !== target);
        return closing
            ? direct(['tab', 'close', target], others)
            : direct(['tab', target], [...others, target]);
    }
    if (verb === 'tab' || (!current && simpleOpen(args))) {
        const { label, rest } = newTab(args.slice(verb === 'tab' ? 2 : 1), identity.label, tabs);
        return direct(['tab', 'new', '--label', label, ...rest], [...tabs, label]);
    }
    if (verb === 'batch') {
        validateBatch(args);
    }
    return {
        nextTabs: current ? tabs : [identity.label],
        preambleArgs: current
            ? selectTab(current, live, args)
            : ['tab', 'new', '--label', identity.label],
        runArgs: args,
    } satisfies PlannedBrowserInvocation;
}

function validateBatch(args: readonly string[]) {
    for (const line of args.slice(1)) {
        if (line === '--bail' || line === '--json') {
            continue;
        }
        const words = line.trim().split(/\s+/u);
        if (
            !/^[a-z]+$/u.test(words[0] ?? '') ||
            ['tab', 'batch', 'logins', 'autofill'].includes(words[0] ?? '')
        ) {
            throw new Error('Run tab commands separately. Run logins and autofill separately too.');
        }
        validateBrowserCommand(words);
    }
}

function newTab(rest: string[], initial: string, tabs: readonly string[]) {
    const labelAt = rest.findIndex((arg) => arg === '--label' || arg.startsWith('--label='));
    const option = rest[labelAt];
    const label =
        option === '--label'
            ? rest[labelAt + 1]
            : (option?.slice(8) ??
              (tabs.length ? 'haus-' + crypto.randomUUID().slice(0, 8) : initial));
    if (
        !label ||
        !/^[a-zA-Z0-9_-]+$/u.test(label) ||
        /^(?:t\d+|new|list|close)$/iu.test(label) ||
        label.startsWith('-') ||
        tabs.includes(label)
    ) {
        throw new Error('Use a unique tab label.');
    }
    if (option) {
        rest.splice(labelAt, option === '--label' ? 2 : 1);
    }
    if (rest.some((arg) => arg.startsWith('--label'))) {
        throw new Error('Use one tab label.');
    }
    return { label, rest };
}

const tabSchema = z.object({
    active: z.boolean(),
    label: z.string().nullish(),
    tabId: z.string(),
    url: z.string().optional(),
});
const tabList = z.object({
    success: z.literal(true),
    data: z.object({ tabs: z.array(tabSchema) }),
});
export function readTabList(output: string) {
    const result = tabList.safeParse(JSON.parse(output));
    if (!result.success) {
        throw new Error('Could not verify this Agent’s browser tab.');
    }
    return result.data.data.tabs;
}

function selectTab(
    label: string,
    live: readonly z.infer<typeof tabSchema>[],
    args: readonly string[]
) {
    const target = live.find((tab) => tab.label === label);
    if (!target) {
        throw new Error('This Agent’s tab is gone. Open a new tab and take a fresh snapshot.');
    }
    if (target.active) {
        return null;
    }
    if (args.some((arg) => /(?:^|\s)@e\d+\b/u.test(arg))) {
        throw new Error(
            'The active tab changed. Take a fresh snapshot of this Agent’s tab before using element references.'
        );
    }
    return ['tab', label];
}

function simpleOpen(args: readonly string[]) {
    return args[0] === 'open' && args.length === 2 && !args[1]?.startsWith('-');
}
