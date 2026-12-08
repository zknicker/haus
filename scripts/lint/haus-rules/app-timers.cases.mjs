import { appTimers } from './app-timers.mjs';
import { testRule } from './rule-tester.mjs';

const featureFile = 'apps/website/src/features/chats/chat-view.ts';
const clockFile = 'apps/website/src/components/time/relative-time.tsx';
const modules = { [clockFile]: 'relative timestamps' };

testRule('app-timers', appTimers, {
    valid: [
        { code: 'setTimeout(close, 200);', filename: 'apps/server/src/x.ts' },
        { code: 'setTimeout(close, 200);', filename: 'apps/website/src/features/x.test.ts' },
        { code: 'setTimeout(close, 200);', filename: 'apps/website/e2e/support/server.ts' },
        { code: 'clearTimeout(timer);', filename: featureFile },
        {
            code: 'const id = setInterval(tick, 1000);',
            filename: clockFile,
            options: [{ modules }],
        },
        {
            code: 'window.setTimeout(done, 1);\nrequestAnimationFrame(paint);',
            filename: featureFile,
            options: [{ allow: { 'apps/website/src/features/chats/chat-view.ts': 2 } }],
        },
        {
            code: 'requestAnimationFrame(flush);\nutils.chat.list.invalidate();',
            filename: clockFile,
            options: [{ modules }],
        },
    ],
    invalid: [
        {
            code: 'setTimeout(close, 200);',
            filename: featureFile,
            errors: [{ messageId: 'timer', data: { name: 'setTimeout' } }],
        },
        {
            code: 'window.requestAnimationFrame(paint);',
            filename: featureFile,
            errors: [{ messageId: 'timer', data: { name: 'requestAnimationFrame' } }],
        },
        {
            code: 'globalThis.setInterval(tick, 1000);',
            filename: featureFile,
            errors: [{ messageId: 'timer', data: { name: 'setInterval' } }],
        },
        {
            code: 'setInterval(tick, 1000);\nvoid query.refetch();',
            filename: clockFile,
            options: [{ modules }],
            errors: [{ messageId: 'intervalFetch' }],
        },
        {
            code: 'const now = Date.now();',
            filename: clockFile,
            options: [{ modules }],
            errors: [{ messageId: 'staleModule' }],
        },
        {
            code: 'setTimeout(close, 200);\nsetTimeout(open, 100);',
            filename: featureFile,
            options: [{ allow: { 'apps/website/src/features/chats/chat-view.ts': 1 } }],
            errors: [{ messageId: 'timer' }, { messageId: 'timer' }],
        },
        {
            code: 'setTimeout(close, 200);',
            filename: featureFile,
            options: [{ allow: { 'apps/website/src/features/chats/chat-view.ts': 4 } }],
            errors: [{ messageId: 'staleCount', data: { count: '1' } }],
        },
    ],
});
