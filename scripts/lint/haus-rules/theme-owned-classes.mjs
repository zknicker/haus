import { isAppProductPath, propertyKey, repoPath } from './rule-scope.mjs';

const selectUtility = /^select-(?:none|text)$/u;
const ringUtility = /^-?(?:inset-ring|outline|ring)(?:-|$)/u;
const focusVariant = /focus/u;
const userSelectKeys = new Set(['userSelect', 'WebkitUserSelect']);

export const themeOwnedClasses = {
    meta: {
        type: 'problem',
        messages: {
            pointerCursor:
                '`{{token}}` puts the pointing hand on an App control. Haus keeps the desktop arrow on every interactive element, links included: drop the class, or use `cursor-(--cursor-interactive)`. See .design/guidelines.md (Cursors).',
            userSelect:
                '`{{token}}` overrides text selection at a call site. styles/global.css owns the policy: chrome never selects, and a content region opts in with `data-selectable-text` on its root. Mark the content region instead. See .design/guidelines.md (Text selection).',
            focusRing:
                '`{{token}}` draws a call-site focus ring. default-theme.css draws every focus ring from the `--focus` tokens and overrides call-site rings, so the class does nothing but drift. Delete it; if an element needs a different ring, change the shared rule set. See .design/guidelines.md (Focus).',
        },
    },
    create(context) {
        if (!isAppProductPath(repoPath(context))) {
            return {};
        }
        const checkText = (node, text) => {
            for (const token of text.split(/\s+/u)) {
                const messageId = tokenProblem(token);
                if (messageId) {
                    context.report({ data: { token }, messageId, node });
                }
            }
        };
        return {
            Literal(node) {
                if (typeof node.value === 'string' && !isModuleSource(node)) {
                    checkText(node, node.value);
                }
            },
            TemplateElement(node) {
                checkText(node, node.value.cooked ?? node.value.raw);
            },
            Property(node) {
                const key = propertyKey(node);
                if (userSelectKeys.has(key)) {
                    context.report({ data: { token: key }, messageId: 'userSelect', node });
                } else if (key === 'cursor' && node.value.value === 'pointer') {
                    context.report({
                        data: { token: 'cursor: pointer' },
                        messageId: 'pointerCursor',
                        node,
                    });
                }
            },
        };
    },
};

function tokenProblem(token) {
    const parts = token.replace(/^!|!$/gu, '').split(/:(?![^[]*\])/u);
    const utility = parts.pop().replace(/^!/u, '');
    if (utility === 'cursor-pointer' || utility === 'cursor-[pointer]') {
        return 'pointerCursor';
    }
    if (selectUtility.test(utility)) {
        return 'userSelect';
    }
    if (ringUtility.test(utility) && parts.some((variant) => focusVariant.test(variant))) {
        return 'focusRing';
    }
    return null;
}

function isModuleSource(node) {
    const parent = node.parent;
    return (
        parent?.source === node &&
        [
            'ExportAllDeclaration',
            'ExportNamedDeclaration',
            'ImportDeclaration',
            'ImportExpression',
        ].includes(parent.type)
    );
}
