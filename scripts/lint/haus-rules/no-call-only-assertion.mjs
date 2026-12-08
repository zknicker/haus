const modifiers = new Set(['not', 'resolves', 'rejects']);
const callOnly = new Set([
    'toHaveBeenCalled',
    'toBeCalled',
    'toHaveBeenCalledTimes',
    'toBeCalledTimes',
]);
const payload = new Set([
    'toHaveBeenCalledWith',
    'toBeCalledWith',
    'toHaveBeenLastCalledWith',
    'lastCalledWith',
    'toHaveBeenNthCalledWith',
    'nthCalledWith',
    'toHaveReturnedWith',
    'toHaveLastReturnedWith',
    'toHaveNthReturnedWith',
]);
const testCallees = new Set(['test', 'it']);
const recordedCalls = new Set(['calls', 'lastCall', 'results']);

export const noCallOnlyAssertion = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            callOnly:
                'Call-only assertion: {{matcher}} proves the function ran, not what it did, so this test passes when the call carries the wrong payload. Assert the payload with toHaveBeenCalledWith, or assert the observable result of the call.',
        },
    },
    create(context) {
        const counted = [];
        const checked = new Set();
        const key = (node, spy) =>
            `${testScope(node)?.start ?? 'file'}:${context.sourceCode.getText(spy)}`;
        return {
            CallExpression(node) {
                const assertion = expectAssertion(node);
                if (assertion && callOnly.has(assertion.matcher)) {
                    counted.push({ assertion, key: key(node, assertion.spy), node });
                } else if (assertion && payload.has(assertion.matcher)) {
                    checked.add(key(node, assertion.spy));
                }
            },
            MemberExpression(node) {
                const { object, property } = node;
                if (
                    !node.computed &&
                    recordedCalls.has(property.name) &&
                    object.type === 'MemberExpression' &&
                    !object.computed &&
                    object.property.name === 'mock'
                ) {
                    checked.add(key(node, object.object));
                }
            },
            'Program:exit'() {
                for (const { assertion, key: spyKey, node } of counted) {
                    if (!checked.has(spyKey)) {
                        const matcher = assertion.negated
                            ? `not.${assertion.matcher}`
                            : assertion.matcher;
                        context.report({ data: { matcher }, messageId: 'callOnly', node });
                    }
                }
            },
        };
    },
};

function testScope(node) {
    for (let current = node.parent; current; current = current.parent) {
        const call = current.parent;
        if (
            (current.type === 'ArrowFunctionExpression' || current.type === 'FunctionExpression') &&
            call?.type === 'CallExpression' &&
            testCallees.has(calleeRoot(call.callee))
        ) {
            return current;
        }
    }
    return undefined;
}

function calleeRoot(node) {
    if (node.type === 'CallExpression') {
        return calleeRoot(node.callee);
    }
    if (node.type === 'MemberExpression') {
        return calleeRoot(node.object);
    }
    return node.type === 'Identifier' ? node.name : undefined;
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
    if (
        subject.type !== 'CallExpression' ||
        subject.callee.type !== 'Identifier' ||
        subject.callee.name !== 'expect'
    ) {
        return undefined;
    }
    const [spy] = subject.arguments;
    return spy ? { matcher: callee.property.name, negated, spy } : undefined;
}
