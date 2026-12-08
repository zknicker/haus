import { jsxName } from './jsx-name.mjs';

const dialogFooters = new Set(['AlertDialog.Footer', 'Drawer.Footer', 'Modal.Footer']);
const dismissableBackdrops = new Set(['AlertDialog.Backdrop', 'Modal.Backdrop']);

export const herouiDialog = {
    meta: {
        type: 'problem',
        messages: {
            formWrapsDialog:
                'Form wraps dialog compound parts, which collapses the dialog layout and unpins the footer. Put the Form inside the Body slot and let footer buttons submit it by id. See docs/internals/react.md.',
            undismissable:
                '{{name}} has no `isDismissable`. A Haus Modal or AlertDialog closes on an outside click, the same as Cancel. Add `isDismissable`, or `isDismissable={!pending}` while a submit must finish.',
        },
    },
    create(context) {
        const openForms = [];
        const reported = new Set();
        return {
            JSXElement(node) {
                const name = jsxName(node);
                if (name === 'Form') {
                    openForms.push(node);
                    return;
                }
                if (dismissableBackdrops.has(name) && !hasAttribute(node, 'isDismissable')) {
                    context.report({
                        data: { name },
                        messageId: 'undismissable',
                        node: node.openingElement,
                    });
                }
                if (!dialogFooters.has(name)) {
                    return;
                }
                for (const form of openForms) {
                    if (!reported.has(form)) {
                        reported.add(form);
                        context.report({ messageId: 'formWrapsDialog', node: form });
                    }
                }
            },
            'JSXElement:exit'(node) {
                if (openForms.at(-1) === node) {
                    openForms.pop();
                }
            },
        };
    },
};

function hasAttribute(element, name) {
    return element.openingElement.attributes.some(
        (attribute) =>
            attribute.type === 'JSXSpreadAttribute' ||
            (attribute.type === 'JSXAttribute' && attribute.name.name === name)
    );
}
