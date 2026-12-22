import { jsxName } from './jsx-name.mjs';

const overlayRoots = new Set(['AlertDialog', 'Drawer', 'Modal']);

export const herouiOverlayState = {
    meta: {
        type: 'problem',
        messages: {
            stateOnRoot:
                'Put isOpen and onOpenChange on {{name}}.Backdrop and drop the {{name}} root. The root only hosts a Trigger; without one it mounts an empty press responder.',
        },
    },
    create(context) {
        const imported = new Set();
        const openRoots = [];
        return {
            ImportDeclaration(node) {
                if (node.source.value !== '@heroui/react') {
                    return;
                }
                for (const specifier of node.specifiers) {
                    if (overlayRoots.has(specifier.local.name)) {
                        imported.add(specifier.local.name);
                    }
                }
            },
            JSXElement(node) {
                const name = jsxName(node);
                if (imported.has(name)) {
                    openRoots.push({ hasTrigger: false, name, node });
                    return;
                }
                const root = openRoots.at(-1);
                if (root && name === `${root.name}.Trigger`) {
                    root.hasTrigger = true;
                }
            },
            'JSXElement:exit'(node) {
                if (openRoots.at(-1)?.node !== node) {
                    return;
                }
                const { hasTrigger, name } = openRoots.pop();
                const state = node.openingElement.attributes.find(
                    (attribute) =>
                        attribute.type === 'JSXAttribute' && attribute.name.name === 'isOpen'
                );
                if (state && !hasTrigger) {
                    context.report({ data: { name }, messageId: 'stateOnRoot', node: state });
                }
            },
        };
    },
};
