import { jsxName } from './jsx-name.mjs';

const compoundSlots = new Set([
    'AlertDialog.Footer',
    'AlertDialog.Header',
    'Drawer.Footer',
    'Drawer.Header',
    'Modal.Footer',
    'Modal.Header',
    'Sheet.Header',
]);
const describedHeaders = new Set(['Drawer.Header', 'Modal.Header', 'Sheet.Header']);
const layoutElements = new Set(['div', 'section', 'span']);

export const herouiCompoundChildren = {
    meta: {
        type: 'problem',
        messages: {
            layoutChild:
                'Layout element as a direct child of a HeroUI compound header/footer. Compose the compound parts instead; custom layout belongs in the Body slot. See docs/internals/react.md.',
            styledDescription:
                "A dialog header's description is a plain <p>; the theme styles it. Drop the className.",
        },
    },
    create(context) {
        return {
            JSXElement(node) {
                const slot = jsxName(node);
                if (!compoundSlots.has(slot)) {
                    return;
                }
                for (const child of node.children) {
                    if (child.type !== 'JSXElement') {
                        continue;
                    }
                    const name = jsxName(child);
                    if (layoutElements.has(name)) {
                        context.report({ messageId: 'layoutChild', node: child });
                    } else if (name === 'p' && describedHeaders.has(slot) && hasClassName(child)) {
                        context.report({ messageId: 'styledDescription', node: child });
                    }
                }
            },
        };
    },
};

function hasClassName(element) {
    return element.openingElement.attributes.some(
        (attribute) => attribute.type === 'JSXAttribute' && attribute.name.name === 'className'
    );
}
