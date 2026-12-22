import { expect, test } from 'bun:test';
import { nextLook } from './buddy-looks.ts';

test('waits for the next look instead of running all the time', () => {
    expect(nextLook(0)).toMatchObject({ delay: 380, look: { eyes: 'translate(1.38px, -0.72px)' } });
    expect(nextLook(380)).toMatchObject({ delay: 1266, look: { eyes: 'blink' } });
    expect(nextLook(4811)).toMatchObject({ delay: 1899, look: { at: 380 } });
    expect(nextLook(6330 * 3 + 4374)).toMatchObject({ delay: 437, look: { eyes: 'none' } });
});
