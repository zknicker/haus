import { agentHtmlSandbox } from './agent-html-sandbox.mjs';
import { testRule } from './rule-tester.mjs';

const cardFile = 'apps/website/src/features/chats/visual-card.tsx';

testRule(
    'agent-html-sandbox',
    agentHtmlSandbox,
    {
        valid: [
            { code: '<iframe sandbox={agentHtmlSandbox} srcDoc={html} />', filename: cardFile },
            {
                code: "export const agentHtmlSandbox = 'allow-forms allow-popups allow-scripts';",
                filename: 'packages/haus-api/src/widgets/visual/frame.ts',
            },
            {
                code: "expect(sandbox).not.toContain('allow-same-origin');",
                filename: 'packages/haus-api/src/widgets/visual/frame.test.ts',
            },
        ],
        invalid: [
            {
                code: '<iframe sandbox="allow-scripts allow-same-origin" srcDoc={html} />',
                filename: cardFile,
                errors: [{ messageId: 'sameOrigin' }],
            },
            {
                code: "export const agentHtmlSandbox = 'allow-scripts allow-same-origin';",
                filename: 'packages/haus-api/src/widgets/visual/frame.ts',
                errors: [{ messageId: 'sameOrigin' }],
            },
            {
                code: `const sandbox = \`\${agentHtmlSandbox} allow-same-origin\`;`,
                filename: 'apps/website/electron/visual-window.cjs',
                errors: [{ messageId: 'sameOrigin' }],
            },
        ],
    },
    'tsx'
);
