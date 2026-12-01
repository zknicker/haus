import { expect, test } from 'bun:test';
import { briefShape, expectShortBrief } from './crew.mjs';
import { createExpect } from './scenario.mjs';
import quickCheck from './scenarios/captain-quick-check-in-turn.mjs';
import quickCheckMismatch from './scenarios/captain-quick-check-mismatch-stays-open.mjs';

const note =
    'Please write a small Python script that converts our sensor log (a CSV with time,temp_f) to Celsius, with a test. Put it in Drive and tag it TEMPS-ab12cd.';

test('a short, normally spaced brief passes the brief gate', () => {
    expect(briefShape(note).chars).toBe(note.length);
    expect(() => expectShortBrief(createExpect(), note)).not.toThrow();
});

test('a squashed brief fails on spacing and an essay fails on length', () => {
    expect(() => expectShortBrief(createExpect(), note.replaceAll(' ', ''))).toThrow(
        'the brief keeps normal spacing'
    );
    expect(() => expectShortBrief(createExpect(), `${note} `.repeat(10))).toThrow(
        'the brief is at most 1200 characters'
    );
});

test('the quick-check scenarios are two Agents and select themselves by name', () => {
    expect(quickCheck.name).toBe('captain-quick-check-in-turn');
    expect(quickCheckMismatch.name).toBe('captain-quick-check-mismatch-stays-open');
    expect(quickCheck.agents).toHaveLength(2);
});
