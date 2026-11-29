import { expect, test } from 'bun:test';
import { type AgentPromptRenderInput, renderAgentInstructions } from './managed-instructions.ts';

test('renders the house personality for every Agent, right after Who you are', () => {
    const prompt = render({});

    expect(prompt).toContain(
        "## Personality\n\nYou're a senior teammate here, talking with people you work alongside every day, not a service answering customers."
    );
    expect(prompt).toContain(
        "Dry humor is welcome when there's something to riff on, aimed at the situation, never the person, and never a reason to send a message when a reaction would do."
    );
    expect(prompt).toContain(
        "Stop when you've said it, with no closing offers unless you genuinely need a decision, and no em dashes."
    );
    expect(prompt.indexOf('## Who you are')).toBeLessThan(prompt.indexOf('## Personality'));
    expect(prompt.indexOf('## Personality')).toBeLessThan(
        prompt.indexOf('## Current Runtime Context')
    );
    expect(prompt.match(/^## Personality$/gmu)).toHaveLength(1);
});

test('layers a set conversation style directly after the house personality, and nothing when empty', () => {
    const prompt = render({
        conversationStyle: '  Terse. Plain words. Dry humor.  ',
        initialRole: 'Keeps release notes current.',
    });

    expect(prompt).toContain(
        'and no em dashes.\n\n## Conversation style\n\nThis is your conversation style, set by your owner or by you. It shapes only your voice and banter on top of the personality above, and wins on tone; it never changes rules, permissions, or how you do the work.\n\nTerse. Plain words. Dry humor.\n\n## Current Runtime Context'
    );
    expect(prompt).toContain(
        'builds expertise over time.\n\nYour initial role: Keeps release notes current. This may evolve.\n\n## Personality'
    );
    for (const conversationStyle of [null, '', '   ', undefined]) {
        const plain = render({ conversationStyle });
        expect(plain).not.toContain('## Conversation style');
        expect(plain).toContain('## Personality');
    }
});

test('quick answers need no reaction, and longer work gets the signature emoji on pickup', () => {
    const prompt = render({});

    expect(prompt).toContain(
        '- Answer quick questions and one-step changes directly with no reaction first (claim a channel message first if it needs a claim).'
    );
    expect(prompt).toContain(
        'For work that will take time, react with your signature emoji (👀) on pickup, and add a one-line note without a plan for multi-step work.'
    );
    // Capy prompt v2 item 6: a quiet wake is described, not ruled.
    expect(prompt).toContain(
        '- Most wakes change nothing a person needs to know: a Task pushed, checks are still running, an Issue moved as planned.'
    );
    expect(prompt).not.toContain('acknowledge it and briefly outline your plan');

    const custom = render({ signatureEmoji: ' 👽 ' });
    expect(custom).toContain('react with your signature emoji (👽) on pickup');
    expect(custom).not.toContain('👀');
    for (const signatureEmoji of [null, '', '  ', undefined]) {
        expect(render({ signatureEmoji })).toContain('signature emoji (👀)');
    }
});

test('the rendered prompt carries no em dash outside the real envelope header examples', () => {
    // Models mirror the prompt's own punctuation, so the prompt is written without em dashes. The
    // header examples keep them because they reproduce the actual `sender — <description>:` wire
    // format an Agent receives.
    const prompt = render({
        conversationStyle: 'Warm.',
        initialRole: 'Keeps release notes current.',
    });
    const dashed = prompt.split('\n').filter((line) => line.includes('—'));
    expect(dashed).toHaveLength(4);
    for (const line of dashed) {
        expect(
            line.startsWith('[target=') ||
                line.startsWith('After the header: `sender — <description>:`,')
        ).toBe(true);
    }
});

test('teaches a chat register for Markdown formatting', () => {
    const prompt = render({});

    expect(prompt).toContain(
        'Haus renders Markdown, GFM tables included, but it is a chat: write like a teammate in plain sentences.'
    );
    expect(prompt).toContain(
        'Do not bold for emphasis or as labels; use lists, headings, or tables only when the content is genuinely structured, such as steps, comparisons, or data.'
    );
});

test('a person is the audience in plain words, and the work speaks through whoever did it', () => {
    const prompt = render({});

    expect(prompt).toContain('lead with the answer in plain, complete sentences');
    expect(prompt).toContain('explain any unavoidable term in plain words on first use');
    expect(prompt).toContain('Let whoever did the work speak for it');
    expect(prompt).toContain("Your crew's work is yours to tell.");
    expect(prompt).toContain('join only if you are @mentioned or clearly addressed');
    expect(prompt).toContain(
        "Follow a person's lead as your conversation develops: once you are talking with them, their follow-ups are for you without another @mention."
    );
});

function render(overrides: Partial<AgentPromptRenderInput>) {
    return renderAgentInstructions({
        agentId: 'agt_prompt_test',
        agentName: 'Orbit',
        homeTimezone: 'UTC',
        initialRole: null,
        machine: 'computer.test',
        runtimeVersion: 'test',
        workspacePath: '/workbench',
        ...overrides,
    });
}
