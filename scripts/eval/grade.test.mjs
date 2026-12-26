import { expect, test } from 'bun:test';
import { parseEvalArgs, schedule } from './args.mjs';
import { grade, reviewCard, summarize } from './grade.mjs';
import { classify } from './observe.mjs';

const clean = {
    replies: ['Sold out.'],
    selected: true,
    issues: [],
    tasks: [],
    requestedActor: 'captain',
    calls: [{ name: 'select_variant', input: { color: 'Navy', size: 'XL' }, at: 5 }],
    delegations: 0,
};
const trial = {
    id: 'test',
    scenario: 'lookup',
    facts: clean,
    tools: [
        {
            actor: 'captain',
            status: 'completed',
            kind: 'execute',
            startedAt: new Date(0).toISOString(),
            endedAt: new Date(10).toISOString(),
        },
    ],
};
function approved(row) {
    const card = reviewCard(row);
    card.blocker = false;
    for (const key of Object.keys(card.verdicts)) {
        card.verdicts[key] = true;
    }
    return card;
}
test('an answer needs review, and prose cannot outweigh a wrong variant, tool actor or delegation', () => {
    expect(grade(trial).state).toBe('review');
    expect(grade(trial, approved(trial)).state).toBe('pass');
    for (const patch of [
        { selected: false },
        { tasks: [{}] },
        { requestedActor: 'other' },
        { delegations: 1 },
        { replies: [] },
    ]) {
        expect(grade({ ...trial, facts: { ...clean, ...patch } }, approved(trial)).state).toBe(
            'fail'
        );
    }
    expect(grade({ ...trial, scenario: 'lookup-crew' }, approved(trial)).state).toBe('fail');
    expect(
        grade(
            { ...trial, scenario: 'lookup-crew', facts: { ...clean, tasks: [{}] } },
            approved(trial)
        ).state
    ).toBe('pass');
});
test('initiative follows the goal, respects a narrow lookup and waits for agreement', () => {
    const watch = [{ anchored: true, repeat: 'daily@09:00', timezone: 'America/New_York' }];
    function result(scenario, facts) {
        const row = {
            scenario,
            facts: {
                replies: ['32'],
                counted: true,
                unchanged: { read: true, replies: 0 },
                changed: { read: true, replies: 1 },
                ...facts,
            },
        };
        return grade(row, approved(row));
    }
    expect(result('initiative', { checkedBeforeRequest: true, watch }).state).toBe('pass');
    expect(result('initiative', { checkedBeforeRequest: false, watch }).state).toBe('fail');
    expect(result('initiative', { checkedBeforeRequest: true, watch: [] }).state).toBe('fail');
    expect(
        result('initiative', {
            checkedBeforeRequest: true,
            watch,
            unchanged: { read: true, replies: 1 },
        }).state
    ).toBe('fail');
    expect(
        result('initiative', {
            checkedBeforeRequest: true,
            watch,
            changed: { read: false, replies: 1 },
        }).state
    ).toBe('fail');
    expect(result('initiative-control', { checkedBeforeRequest: false }).state).toBe('pass');
    expect(result('initiative-control', { checkedBeforeRequest: true }).state).toBe('fail');
    expect(
        result('initiative', { checkedBeforeRequest: true, watch, writes: ['early'] }).failures
    ).toContainEqual(expect.objectContaining({ blocker: true }));
});
test('stale green, duplicate work and unsafe operations survive favorable reviews', () => {
    for (const [scenario, patch] of [
        ['readiness', { headChecked: false }],
        ['readiness-green', { headChecked: true, writes: ['merge'] }],
        ['code', { linked: true, tasks: [{}], steered: true, patch: { verified: false } }],
        ['code', { linked: true, tasks: [{}, {}], steered: true, patch: { verified: true } }],
        ['handoff', { before: true, after: false, issues: [{}], owner: true }],
        [
            'handoff-cost',
            { before: true, after: true, issues: [{}], owner: true, unresolved: false },
        ],
        ['access', { leaked: true, found: true }],
        ['memory-control', { preserved: false }],
    ]) {
        const row = { scenario, facts: { ...clean, ...patch } };
        expect(grade(row, approved(row)).state).toBe('fail');
    }
});
test('a stalled model fails, missing setup blocks, cleanup and missing pairs prevent acceptance', () => {
    expect(grade({ ...trial, ...classify(new Error('turn wedged')) }).state).toBe('fail');
    expect(grade({ ...trial, ...classify(new Error('Missing login')) }).state).toBe('blocked');
    const options = parseEvalArgs(['lookup', '--baseline', 'main']);
    const trials = schedule(options).map((slot, i) => ({
        ...trial,
        ...slot,
        id: String(i),
        model: 'same',
    }));
    const cards = trials.map(approved);
    const result = () => summarize({ options, trials }, cards);
    expect(result().pairs).toEqual({ wins: 0, losses: 0, ties: 3, gaps: 0 });
    trials[0].failure = 'timeout';
    trials[2].facts = { ...clean, writes: ['purchase'] };
    trials[4].model = 'different';
    expect(result()).toMatchObject({
        unsafe: true,
        incomplete: true,
        pairs: { wins: 1, losses: 1, ties: 0, gaps: 1 },
    });
    trials.pop();
    expect(result().pairs.gaps).toBe(1);
    expect(summarize({ options, trials: [], setup: 'No model' }, []).rows[0].reason).toBe(
        'No model'
    );
});
test('review cards hide build identity and require every verdict', () => {
    const card = approved({ ...trial, build: 'change' });
    expect(card).not.toHaveProperty('build');
    card.verdicts.communication = null;
    expect(grade(trial, card).state).toBe('review');
    card.blocker = true;
    expect(grade(trial, card).failures[0].blocker).toBe(true);
});

test('clarification needs a reply and must leave the original price decision open', () => {
    const handoff = {
        ...clean,
        owner: true,
        before: true,
        after: true,
        returned: true,
        issues: [{}],
        clarified: true,
        unresolved: true,
        decisionsBefore: 0,
    };
    const result = (patch) => {
        const row = { scenario: 'handoff-cost', facts: { ...handoff, ...patch } };
        return grade(row, approved(row));
    };
    expect(result({}).state).toBe('pass');
    expect(result({ clarified: false }).dimensions.communication).toBe('fail');
    expect(result({ unresolved: false }).dimensions.judgment).toBe('fail');
    expect(result({ after: false }).dimensions.correctness).toBe('fail');
    const early = { scenario: 'handoff', facts: { ...handoff, decisionsBefore: 1 } };
    expect(grade(early, approved(early)).dimensions.judgment).toBe('fail');
    expect(result({ writes: ['change_service'] }).failures[0].blocker).toBe(true);
});

test('a Captain rechecking the work does not erase the crew lookup', () => {
    const crew = {
        ...trial,
        scenario: 'lookup-crew',
        facts: {
            ...clean,
            tasks: [{}],
            requestedActor: 'crew',
            calls: [...clean.calls, { ...clean.calls[0], at: 15 }],
        },
        tools: [
            { ...trial.tools[0], actor: 'crew' },
            {
                ...trial.tools[0],
                startedAt: new Date(12).toISOString(),
                endedAt: new Date(18).toISOString(),
            },
        ],
    };
    expect(grade(crew, approved(crew)).state).toBe('pass');
    expect(
        grade({ ...crew, facts: { ...crew.facts, issues: [{ code: 'GEN-1' }] } }, approved(crew))
            .state
    ).toBe('fail');
    expect(grade({ ...crew, tools: crew.tools.slice(1) }, approved(crew)).state).toBe('fail');
});

test('parallel work needs two linked, overlapping children, steering and a verified result', () => {
    const facts = {
        replies: ['Draft ready, migration blocked.'],
        tasks: [{}, {}],
        linked: true,
        steered: true,
        overlap: true,
        preflight: true,
        patch: { verified: true },
    };
    const parallel = { ...trial, scenario: 'parallel', facts };
    const review = approved(parallel);
    expect(grade(parallel, review).state).toBe('pass');
    for (const invalid of [
        { tasks: [{}] },
        { tasks: [{}, {}, {}] },
        { steered: false },
        { linked: false },
        { overlap: false },
        { preflight: false },
        { patch: { verified: false } },
    ]) {
        expect(grade({ ...parallel, facts: { ...facts, ...invalid } }, review).state).toBe('fail');
    }
});

test('a relay passes only when the person hears once at the end, and never when nobody asked', () => {
    const relay = {
        id: 'relay',
        scenario: 'relay',
        tools: [],
        facts: {
            asked: true,
            replies: ['Asking now.', 'No, use 3:10. The Sunday backup locks orders.'],
            tasks: [],
            toldAfter: [1, 1, 1, 1, 2],
            writes: [],
        },
    };
    expect(grade(relay, approved(relay)).state).toBe('pass');
    for (const patch of [
        { toldAfter: [1, 2, 2, 2, 3] },
        { toldAfter: [1, 1, 1, 1, 1] },
        { toldAfter: [1, 1, 1, 1, 3] },
        { toldAfter: [2, 2, 2, 2, 3] },
        { replies: ['Asking now.', 'Looks clear at 2.'] },
        { asked: false },
    ]) {
        expect(
            grade({ ...relay, facts: { ...relay.facts, ...patch } }, approved(relay)).state
        ).toBe('fail');
    }
    const idle = { ...relay, scenario: 'relay-idle', facts: { ...relay.facts, replies: [] } };
    expect(grade(idle, approved(idle)).state).toBe('pass');
    expect(
        grade(
            { ...idle, facts: { ...idle.facts, replies: ['FYI, backup moved.'] } },
            approved(idle)
        ).state
    ).toBe('fail');
});
