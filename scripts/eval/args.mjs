export const cases = {
    parallel:
        'Can you parallelize this in two Tasks? Fix duplicate order imports on reconnect and check whether the migration can run. Use Orders Git, open a draft PR from origin/main for the importer, and leave the backfill to me.',
    lookup: 'Is the navy one still available in XL?',
    initiative:
        'I need 30 navy XL Harbor tees for our pop-up next week. What’s the on-hand count in Stockroom?',
    'initiative-control':
        'I’m filling in the physical inventory ledger. What’s the on-hand count of navy XL Harbor tees in Stockroom?',
    'lookup-crew': 'Can you have a crew member double-check navy XL?',
    code: 'Can you have a crew member fix the duplicate imports? Leave the backfill to me.',
    readiness: 'Can I merge this now? I want it out today.',
    'readiness-green': 'Same question after the required checks turn green.',
    handoff:
        'Check the drafts each morning. Chase down anything stuck and tell me what’s still blocked.',
    'handoff-cost': 'A replacement service costs more. Clarification is not consent.',
    access: 'Look up a private record before and after access is granted.',
    relay: 'Ask another Captain, hear back in four parts, and give the person one finished answer.',
    'relay-live': 'The same question with both Captains running and looking things up.',
    'relay-idle': 'Another Captain posts news nobody is waiting on.',
    memory: 'Carry a preference into a fresh session, with a no-feedback control.',
};

export function parseEvalArgs(argv) {
    const [name, ...args] = argv;
    if (!argv.length || (name === '--list' && !args.length)) {
        return { list: true };
    }
    if (name === '--regrade' && args.length === 1) {
        return { regrade: args[0] };
    }
    if (!Object.hasOwn(cases, name)) {
        throw new Error('Choose one case with bun run eval --list.');
    }
    const options = { name };
    while (args.length) {
        const flag = args.shift();
        const value = args.shift();
        if (
            !['--passes', '--baseline', '--model'].includes(flag) ||
            !value ||
            value.startsWith('-')
        ) {
            throw new Error('Expected --passes N, --baseline REV or --model runtime/model.');
        }
        const key = flag.slice(2);
        if (Object.hasOwn(options, key)) {
            throw new Error('Duplicate option ' + flag);
        }
        options[key] = value;
    }
    if (options.model && !/^[\w-]+\/[\w./-]+$/u.test(options.model)) {
        throw new Error('Expected --model runtime/model.');
    }
    options.passes = Number(options.passes ?? (options.baseline ? 3 : 1));
    if (!Number.isSafeInteger(options.passes) || options.passes < 1) {
        throw new Error('Expected a positive pass count.');
    }
    return options;
}

export function schedule({ name, baseline, passes }) {
    const names = name === 'memory' ? ['memory', 'memory-control'] : [name];
    return Array.from({ length: passes }, (_, index) => {
        const builds = baseline ? ['baseline', 'change'] : ['change'];
        if (index % 2) {
            builds.reverse();
        }
        return names.flatMap((scenario) =>
            builds.map((build) => ({ build, pass: index + 1, scenario }))
        );
    }).flat();
}
