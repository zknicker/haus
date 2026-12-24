import { expect, test } from 'bun:test';
import { starterHausRules } from './starter-rules.ts';

test('a fresh team can edit its writing and reporting conventions in Drive', () => {
    expect(starterHausRules).toContain('Aim dry humor at the situation, never the person.');
    expect(starterHausRules).toContain('Skip em dashes and closing offers.');
    expect(starterHausRules).toContain(
        'Use lists, headings or tables for steps, comparisons and data.'
    );
    expect(starterHausRules).toContain('Skip bold labels and emphasis.');
    expect(starterHausRules).toContain('one or two sentences');
    expect(starterHausRules).toContain('Link detailed evidence in a Markdown report.');
    expect(starterHausRules).toContain('Keep run dates and run IDs out of both.');
});

test('the title rule covers every Task, whoever started it', () => {
    expect(starterHausRules).toContain(
        'This covers crew Tasks you start and your own Task when it needs a name.'
    );
    expect(starterHausRules).toContain('“📦 Check late shipments”');
});

test('starter etiquette distinguishes an acknowledgment from a request', () => {
    expect(starterHausRules).toContain('leave a pure FYI unanswered');
    expect(starterHausRules).toContain('one fitting emoji reaction');
    expect(starterHausRules).toContain('If it includes a request, answer it instead.');
    expect(starterHausRules).toContain('welcome them once');
});
