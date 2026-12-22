import { testRule } from './rule-tester.mjs';
import { timerFetch } from './timer-fetch.mjs';

const options = [{ allow: { 'clock.ts': 'relative timestamps' } }];

testRule('timer-fetch', timerFetch, {
    valid: [
        'window.setTimeout(hide, 200);',
        'requestAnimationFrame(draw);',
        'void utils.task.list.invalidate();',
        { code: 'setInterval(tick, 1000);', filename: '/repo/clock.ts', options },
        {
            code: 'setTimeout(() => client.task.list.query(input), 50);',
            filename: '/repo/clock.ts',
            options,
        },
    ],
    invalid: [
        { code: 'window.setInterval(tick, 1000);', errors: [{ messageId: 'interval' }] },
        {
            code: 'setTimeout(() => client.task.list.query(input), 50);',
            errors: [{ messageId: 'timer' }],
        },
        {
            code: 'requestAnimationFrame(() => query.refetch());',
            errors: [{ messageId: 'timer' }],
        },
        {
            code: 'setInterval(() => query.refetch(), 1000);',
            filename: '/repo/clock.ts',
            options,
            errors: [{ messageId: 'intervalFetch' }],
        },
        {
            code: 'const a = 1;',
            filename: '/repo/clock.ts',
            options,
            errors: [{ messageId: 'staleAllowance' }],
        },
    ],
});
