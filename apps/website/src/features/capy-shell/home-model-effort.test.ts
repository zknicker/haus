import { expect, test } from 'bun:test';
import { homeEffort, homeEfforts } from './home-model-effort.ts';

const opus = {
    defaultReasoningEffort: 'high' as const,
    id: 'claude-opus-5-5',
    label: 'Claude Opus 5.5',
    reasoningEfforts: ['low' as const, 'medium' as const, 'high' as const, 'max' as const],
};

test('a picked effort sticks while the model supports it, else the model default applies', () => {
    expect(homeEffort(opus, null)).toBe('high');
    expect(homeEffort(opus, 'max')).toBe('max');
    expect(homeEffort(opus, 'xhigh')).toBe('high');
    expect(homeEffort(null, 'max')).toBeNull();
});

test('a model that reports no efforts offers the original three, and default is never a level', () => {
    const plain = { id: 'sol', label: 'Sol' };
    expect(homeEfforts(plain)).toEqual(['low', 'medium', 'high']);
    expect(homeEffort(plain, null)).toBe('medium');
    expect(homeEfforts({ ...plain, reasoningEfforts: ['default' as const] })).toEqual([]);
    expect(homeEffort({ ...plain, reasoningEfforts: ['default' as const] }, null)).toBeNull();
});
