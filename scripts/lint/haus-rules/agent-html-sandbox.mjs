import { isTestPath, repoPath } from './rule-scope.mjs';

const sameOrigin = /allow-same-origin/u;

export const agentHtmlSandbox = {
    meta: {
        type: 'problem',
        messages: {
            sameOrigin:
                'Agent-authored HTML runs in an opaque-origin sandbox. `allow-same-origin` would give it the App origin: its cookies, storage, and DOM. Use `agentHtmlSandbox` from @haus/api/widgets/visual/frame and pin outside resources in its CSP instead. See docs/internals/agent-html.md.',
        },
    },
    create(context) {
        if (isTestPath(repoPath(context))) {
            return {};
        }
        const check = (node, text) => {
            if (sameOrigin.test(text)) {
                context.report({ messageId: 'sameOrigin', node });
            }
        };
        return {
            Literal(node) {
                if (typeof node.value === 'string') {
                    check(node, node.value);
                }
            },
            TemplateElement: (node) => check(node, node.value.raw),
        };
    },
};
