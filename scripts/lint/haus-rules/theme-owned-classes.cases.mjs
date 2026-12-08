import { testRule } from './rule-tester.mjs';
import { themeOwnedClasses } from './theme-owned-classes.mjs';

const featureFile = 'apps/website/src/features/chats/chat-row.tsx';

testRule(
    'theme-owned-classes',
    themeOwnedClasses,
    {
        valid: [
            {
                code: '<button className="cursor-(--cursor-interactive) outline-none hover:bg-surface-hover" />',
                filename: featureFile,
            },
            {
                code: '<div className="focus-visible:bg-surface-hover focus-within:opacity-100 ring-1 ring-border" />',
                filename: featureFile,
            },
            { code: '<div data-selectable-text className="grid gap-2" />', filename: featureFile },
            {
                code: "import { isSelectAllShortcut } from '../../lib/select-all.ts';",
                filename: featureFile,
            },
            { code: "const label = 'select-all shortcut';", filename: featureFile },
            {
                code: '<div className="[font-family:select-none] cursor-grab active:cursor-grabbing" />',
                filename: featureFile,
            },
            { code: "const page = { cursor: '4' };", filename: featureFile },
            {
                code: '<div className="cursor-pointer select-none" />',
                filename: 'apps/server/src/x.tsx',
            },
            {
                code: '<div className="cursor-pointer select-none" />',
                filename: 'apps/website/src/features/chats/chat-row.test.tsx',
            },
        ],
        invalid: [
            {
                code: '<button className="flex cursor-pointer items-center" />',
                filename: featureFile,
                errors: [{ messageId: 'pointerCursor', data: { token: 'cursor-pointer' } }],
            },
            {
                code: "const row = cn('flex', active && 'hover:cursor-pointer');",
                filename: featureFile,
                errors: [{ messageId: 'pointerCursor', data: { token: 'hover:cursor-pointer' } }],
            },
            {
                code: "<div style={{ cursor: 'pointer' }} />",
                filename: featureFile,
                errors: [{ messageId: 'pointerCursor', data: { token: 'cursor: pointer' } }],
            },
            {
                code: '<span className="tabular-nums select-none" />',
                filename: featureFile,
                errors: [{ messageId: 'userSelect', data: { token: 'select-none' } }],
            },
            {
                code: `const body = \`text-sm \${tone} md:select-text\`;`,
                filename: featureFile,
                errors: [{ messageId: 'userSelect', data: { token: 'md:select-text' } }],
            },
            {
                code: "<div style={{ userSelect: 'none', WebkitUserSelect: 'none' }} />",
                filename: featureFile,
                errors: [
                    { messageId: 'userSelect', data: { token: 'userSelect' } },
                    { messageId: 'userSelect', data: { token: 'WebkitUserSelect' } },
                ],
            },
            {
                code: '<a className="outline-none focus-visible:ring-2 focus-visible:ring-focus" />',
                filename: featureFile,
                errors: [
                    { messageId: 'focusRing', data: { token: 'focus-visible:ring-2' } },
                    { messageId: 'focusRing', data: { token: 'focus-visible:ring-focus' } },
                ],
            },
            {
                code: "const ring = 'focus:outline-none data-[focus-visible]:outline-2 group-focus-within:ring-inset';",
                filename: featureFile,
                errors: [
                    { messageId: 'focusRing', data: { token: 'focus:outline-none' } },
                    { messageId: 'focusRing', data: { token: 'data-[focus-visible]:outline-2' } },
                    { messageId: 'focusRing', data: { token: 'group-focus-within:ring-inset' } },
                ],
            },
        ],
    },
    'tsx'
);
