import { jsxName } from './jsx-name.mjs';

export const herouiItemKey = {
    meta: {
        type: 'problem',
        messages: {
            changingId:
                'Give this item a key equal to its id. React Aria throws "Cannot change the id of an item" when a mounted item’s id changes, and the page crashes.',
        },
    },
    create(context) {
        return {
            JSXOpeningElement(node) {
                if (!jsxName({ openingElement: node })?.endsWith('Item')) {
                    return;
                }
                const attribute = (name) =>
                    node.attributes.find(
                        (candidate) =>
                            candidate.type === 'JSXAttribute' && candidate.name.name === name
                    );
                const id = attribute('id');
                if (
                    id?.value?.type === 'JSXExpressionContainer' &&
                    id.value.expression.type === 'ConditionalExpression' &&
                    !attribute('key')
                ) {
                    context.report({ messageId: 'changingId', node: id });
                }
            },
        };
    },
};
