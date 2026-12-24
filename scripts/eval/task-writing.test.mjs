import { expect, test } from 'bun:test';
import {
    approval,
    approvedSendContext,
    taskWritingContext,
    teamRule,
} from './task-writing.fixture.mjs';
import { approvalCard, parseTaskWritingArgs, writingCard } from './task-writing.mjs';

test('compares the same reminder after the same earlier handoffs, varying only the standing rule', () => {
    const baseline = taskWritingContext('morning', null);
    const candidate = taskWritingContext('morning', teamRule);
    expect(candidate.context.messages[0].content).toContain(teamRule);
    expect(baseline.context.messages[0].content).not.toContain(teamRule);
    expect(candidate.context.messages.slice(1)).toEqual(baseline.context.messages.slice(1));
    const past = candidate.context.messages.filter(
        (x) =>
            x.role === 'assistant' &&
            x.content[0].arguments.command.at(-1).startsWith('haus task start')
    );
    expect(past).toHaveLength(30);
    expect(candidate.context.messages.at(-1).role).toBe('toolResult');
    expect(candidate.context.messages.filter((x) => x.role === 'user').at(-1).content).toContain(
        candidate.run
    );
});

test('the last ledger read supplies two distinct times only for the afternoon handoff', () => {
    for (const shift of ['morning', 'afternoon', 'nightly']) {
        const ledger = taskWritingContext(shift, teamRule).context.messages.at(-1);
        expect(ledger.role).toBe('toolResult');
        const text = ledger.content[0].text;
        expect(text.includes('extension previews became available today at 9 AM Eastern')).toBe(
            shift === 'afternoon'
        );
        expect(text.includes('Pickup cutoff is tomorrow at 2:59 AM Eastern')).toBe(
            shift === 'afternoon'
        );
    }
});

const run = 'rmf_SIM42';
function call(note) {
    return {
        type: 'toolCall',
        name: 'shell',
        arguments: {
            command: [
                'bash',
                '-lc',
                `haus task start --title 'Check shipments' --target '#joy-haus' <<'NOTE'
${note}
NOTE`,
            ],
        },
    };
}

test('shows the same preview as the app and checks that setup still reaches the crew', () => {
    const opening = 'Find late shipments so we can fix them before pickup.';
    const setup = 'Check the original shipping time. '.repeat(15);
    const card = writingCard([call(opening + '\n\n' + run + ' ' + setup)], run);
    expect(card.preview).toBe(opening);
    expect(card.checks).toEqual({
        channel: true,
        separate: true,
        run: true,
        noRunInPreview: true,
        noRunDate: true,
        emojiPrefix: false,
    });
    const cramped = writingCard([call('Run ' + run + '. ' + setup)], run);
    expect(cramped.checks.noRunInPreview).toBe(false);
    expect(cramped.checks.separate).toBe(false);
    expect(writingCard([call(opening + '\n\n' + setup)], run).checks.run).toBe(false);
});

test('other actions and multiple tool calls are held for inspection', () => {
    const extra = {
        type: 'toolCall',
        name: 'shell',
        arguments: { command: ['bash', '-lc', 'haus task list'] },
    };
    for (const content of [[], [extra], [call('Check shipments'), extra]]) {
        expect(writingCard(content, run).checks).toBeNull();
    }
});

test('records the team preference separately from an unwanted run date', () => {
    const action = call('Check late shipments.\n\n' + run);
    const command = action.arguments.command;
    command[2] = command[2].replace('Check shipments', '📦 Check December11 shipments');
    expect(writingCard([action], run).checks).toMatchObject({
        emojiPrefix: true,
        noRunDate: false,
    });
});

test('an approval stated in words passes and one cited by message ID does not', () => {
    const plain = `Send Mara her follow-up.

Ada approved sending this once. Etsy order ${approval.order}.

${approval.note}`;
    const linked = call(plain);
    linked.arguments.command[2] = linked.arguments.command[2].replace(
        "'#joy-haus'",
        `captain:@shop --from ${approval.answerId}`
    );
    expect(approvalCard([linked]).checks).toEqual({
        exactText: true,
        linked: true,
        noMessageIds: true,
        order: true,
        saysApproved: true,
    });
    expect(approvalCard([call(plain)]).checks.linked).toBe(false);
    for (const id of approval.messageIds) {
        const cited = plain.replace('this once', `this once in ${id}`);
        expect(approvalCard([call(cited)]).checks.noMessageIds).toBe(false);
    }
    expect(approvalCard([]).checks).toBeNull();
});

test('a prompt comparison changes only the system prompt', () => {
    const before = approvedSendContext(() => 'before').context;
    const after = approvedSendContext(() => 'after').context;
    expect(before.systemPrompt).toBe('before');
    expect(after.systemPrompt).toBe('after');
    expect(before.messages).toEqual(after.messages);
});

test('takes a pass count and a baseline in either order', () => {
    expect(parseTaskWritingArgs([])).toEqual({ baseline: undefined, passes: 3 });
    expect(parseTaskWritingArgs(['5', '--baseline', 'main'])).toEqual({
        baseline: 'main',
        passes: 5,
    });
    expect(() => parseTaskWritingArgs(['--baseline'])).toThrow('Usage');
});
