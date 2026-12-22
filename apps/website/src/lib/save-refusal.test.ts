import { expect, test } from 'bun:test';
import { TRPCClientError } from '@trpc/client';
import { saveRefusal } from './save-refusal.ts';

test('a save that never got an answer says the Server could not be reached', () => {
    const blocked = TRPCClientError.from(new TypeError('Failed to fetch'));
    expect(saveRefusal(blocked).message).toBe('Could not reach the Server.');

    const halfAnswer = TRPCClientError.from(new SyntaxError('Unexpected end of JSON input'));
    expect(saveRefusal(halfAnswer).message).toBe('Could not reach the Server.');
});

test('what the Server said is left as it is', () => {
    const refused = TRPCClientError.from({
        error: { code: -32_600, data: { code: 'CONFLICT' }, message: 'That name is taken.' },
    });
    expect(saveRefusal(refused)).toBe(refused);
});
