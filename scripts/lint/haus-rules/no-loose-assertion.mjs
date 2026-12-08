const modifiers = new Set(['not', 'resolves', 'rejects']);
const throwMatchers = new Set(['toThrow', 'toThrowError']);
const truthiness = new Set(['toBeTruthy', 'toBeFalsy']);
const absence = new Set(['toBeUndefined', 'toBeNull']);
const emptyValues = new Set(['toBe', 'toEqual', 'toStrictEqual']);

export const noLooseAssertion = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            loose: 'Loose assertion: {{matcher}} passes for many wrong values, so this test still passes when the subject returns the wrong thing. Assert the exact expected value with toBe or toEqual.',
            noThrow:
                'Loose assertion: not.{{matcher}} only proves the call returned, and an unexpected throw already fails the test. Assert the exact result of the call with toBe or toEqual.',
        },
    },
    create(context) {
        return {
            CallExpression(node) {
                const assertion = expectAssertion(node);
                if (!assertion) {
                    return;
                }
                const { matcher, negated } = assertion;
                if (negated && throwMatchers.has(matcher)) {
                    context.report({ data: { matcher }, messageId: 'noThrow', node });
                } else if (isLoose(matcher, negated, node.arguments)) {
                    const shown = negated ? `not.${matcher}` : matcher;
                    context.report({ data: { matcher: shown }, messageId: 'loose', node });
                }
            },
        };
    },
};

function isLoose(matcher, negated, [argument]) {
    if (truthiness.has(matcher)) {
        return true;
    }
    if (!negated) {
        return (
            matcher === 'toBeDefined' ||
            (matcher === 'toBeGreaterThan' && isNumber(argument, 0)) ||
            (matcher === 'toBeGreaterThanOrEqual' &&
                (isNumber(argument, 0) || isNumber(argument, 1)))
        );
    }
    return (
        absence.has(matcher) ||
        (matcher === 'toHaveLength' && isNumber(argument, 0)) ||
        (emptyValues.has(matcher) && isEmpty(argument))
    );
}

function isNumber(node, value) {
    return node?.type === 'Literal' && node.value === value;
}

function isEmpty(node) {
    if (!node) {
        return false;
    }
    return (
        (node.type === 'Identifier' && node.name === 'undefined') ||
        (node.type === 'Literal' && node.value === null) ||
        (node.type === 'ArrayExpression' && node.elements.length === 0)
    );
}

function expectAssertion(node) {
    const { callee } = node;
    if (
        callee.type !== 'MemberExpression' ||
        callee.computed ||
        callee.property.type !== 'Identifier'
    ) {
        return undefined;
    }
    let negated = false;
    let subject = callee.object;
    while (
        subject.type === 'MemberExpression' &&
        !subject.computed &&
        modifiers.has(subject.property.name)
    ) {
        negated ||= subject.property.name === 'not';
        subject = subject.object;
    }
    const isExpect =
        subject.type === 'CallExpression' &&
        subject.callee.type === 'Identifier' &&
        subject.callee.name === 'expect';
    return isExpect ? { matcher: callee.property.name, negated } : undefined;
}
