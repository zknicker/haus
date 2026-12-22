import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';
import { jsxName } from './jsx-name.mjs';

const spacingOwners = new Set([
    'AlertDialog',
    'Card',
    'Drawer',
    'ItemCard',
    'ItemCardGroup',
    'Modal',
    'Sheet',
]);
const cancelledSpacing = /(?<![\w-])(?:gap-0|m-0|p-0|pb-0|pe-0|ps-0|pt-0|px-0|py-0)(?![\w.-])/u;

export const herouiSpacingOverride = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            cancelledSpacing:
                'className cancels a HeroUI component’s own spacing. Compose with the component instead; see .design/guidelines.md.',
            staleAllowance,
        },
    },
    create(context) {
        const { report, reportStale } = allowance(context);
        return {
            JSXOpeningElement(node) {
                const owner = jsxName({ openingElement: node })?.split('.')[0];
                if (!spacingOwners.has(owner)) {
                    return;
                }
                const className = classNameText(node);
                if (className === null || !cancelledSpacing.test(className)) {
                    return;
                }
                report({ messageId: 'cancelledSpacing', node });
            },
            'Program:exit': reportStale,
        };
    },
};

function classNameText(opening) {
    const attribute = opening.attributes.find(
        (entry) => entry.type === 'JSXAttribute' && entry.name.name === 'className'
    );
    const value = attribute?.value;
    if (value?.type === 'Literal' && typeof value.value === 'string') {
        return value.value;
    }
    if (value?.type === 'JSXExpressionContainer' && value.expression.type === 'Literal') {
        return typeof value.expression.value === 'string' ? value.expression.value : null;
    }
    return null;
}
