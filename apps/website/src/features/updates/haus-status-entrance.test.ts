import { expect, test } from 'bun:test';
import { hausStatusEntranceMotion } from './haus-status-entrance.tsx';

test('reduced motion fades the status in and out without any transform', () => {
    const entrance = hausStatusEntranceMotion(true);
    expect([entrance.initial, entrance.animate, entrance.exit]).toEqual([
        { opacity: 0 },
        { opacity: 1 },
        { opacity: 0, transition: { duration: 0.12, ease: 'linear' } },
    ]);
});
