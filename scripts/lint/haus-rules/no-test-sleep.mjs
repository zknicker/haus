const timerModules = new Set(['node:timers/promises', 'timers/promises']);
const functionTypes = new Set([
    'ArrowFunctionExpression',
    'FunctionExpression',
    'FunctionDeclaration',
]);
const advice =
    'Await the operation itself, or a promise that its event or callback resolves. In Playwright, await a locator assertion or a response.';

export const noTestSleep = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            sleep: `Fixed sleep: {{call}} waits a guessed amount of time, so the test is slow when the guess is long and flaky under load when it is short. ${advice}`,
            wrapper: `Fixed sleep: {{call}}() resolves after a timer, so it is a sleep under another name. ${advice}`,
        },
    },
    create(context) {
        const timerNames = new Set();
        const sleeps = [];
        const calls = [];
        let fakeTimers = false;
        const record = (node, call, timer) => sleeps.push({ call, node, timer });
        return {
            ImportDeclaration(node) {
                if (!timerModules.has(node.source.value)) {
                    return;
                }
                for (const specifier of node.specifiers) {
                    if (
                        specifier.type === 'ImportSpecifier' &&
                        importedName(specifier) === 'setTimeout'
                    ) {
                        timerNames.add(specifier.local.name);
                    }
                }
            },
            NewExpression(node) {
                if (isPromise(node.callee) && resolvesAfterTimeout(node)) {
                    record(node, 'a promise that resolves from setTimeout', true);
                }
            },
            CallExpression(node) {
                const { callee } = node;
                if (propertyName(callee) === 'useFakeTimers') {
                    fakeTimers = true;
                }
                if (isMember(callee, 'Bun', 'sleep') || isMember(callee, 'Bun', 'sleepSync')) {
                    record(node, `Bun.${callee.property.name}()`, false);
                } else if (isMember(callee, 'scheduler', 'wait')) {
                    record(node, 'scheduler.wait()', false);
                } else if (propertyName(callee) === 'waitForTimeout') {
                    record(node, 'waitForTimeout()', false);
                } else if (callee.type === 'Identifier') {
                    calls.push(node);
                }
            },
            'Program:exit'() {
                const real = sleeps.filter(({ timer }) => !(timer && fakeTimers));
                const wrappers = new Set(real.map(({ node }) => wrapperName(node)).filter(Boolean));
                for (const { call, node } of real) {
                    context.report({ data: { call }, messageId: 'sleep', node });
                }
                for (const node of calls) {
                    const { name } = node.callee;
                    if (timerNames.has(name) && !fakeTimers) {
                        context.report({
                            data: { call: `${name}() from timers/promises` },
                            messageId: 'sleep',
                            node,
                        });
                    } else if (wrappers.has(name)) {
                        context.report({ data: { call: name }, messageId: 'wrapper', node });
                    }
                }
            },
        };
    },
};

function isMember(node, object, property) {
    return (
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.object.type === 'Identifier' &&
        node.object.name === object &&
        node.property.type === 'Identifier' &&
        node.property.name === property
    );
}

function propertyName(node) {
    if (node.type === 'Identifier') {
        return node.name;
    }
    return node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier'
        ? node.property.name
        : undefined;
}

function importedName(specifier) {
    return specifier.imported.type === 'Identifier'
        ? specifier.imported.name
        : specifier.imported.value;
}

function isPromise(node) {
    return node.type === 'Identifier' && node.name === 'Promise';
}

function isSetTimeout(node) {
    return (
        (node.type === 'Identifier' && node.name === 'setTimeout') ||
        isMember(node, 'globalThis', 'setTimeout') ||
        isMember(node, 'window', 'setTimeout')
    );
}

function resolvesAfterTimeout(node) {
    const [executor] = node.arguments;
    if (!executor || !functionTypes.has(executor.type)) {
        return false;
    }
    const [resolve] = executor.params;
    if (resolve?.type !== 'Identifier') {
        return false;
    }
    return expressions(executor.body).some(
        (expression) =>
            expression.type === 'CallExpression' &&
            isSetTimeout(expression.callee) &&
            settles(expression.arguments[0], resolve.name)
    );
}

function settles(handler, resolve) {
    if (handler?.type === 'Identifier') {
        return handler.name === resolve;
    }
    if (!handler || !functionTypes.has(handler.type)) {
        return false;
    }
    return expressions(handler.body).some(
        (expression) =>
            expression.type === 'CallExpression' &&
            expression.callee.type === 'Identifier' &&
            expression.callee.name === resolve
    );
}

function expressions(body) {
    if (body.type !== 'BlockStatement') {
        return [body];
    }
    return body.body
        .filter((statement) => statement.type === 'ExpressionStatement')
        .map(({ expression }) => expression);
}

function wrapperName(sleep) {
    let node = sleep;
    if (node.parent.type === 'AwaitExpression') {
        node = node.parent;
    }
    const { parent } = node;
    const owner =
        functionTypes.has(parent.type) && parent.body === node
            ? parent
            : ['ReturnStatement', 'ExpressionStatement'].includes(parent.type) &&
                parent.parent.type === 'BlockStatement' &&
                parent.parent.body.length === 1 &&
                functionTypes.has(parent.parent.parent?.type)
              ? parent.parent.parent
              : undefined;
    if (!owner) {
        return undefined;
    }
    if (owner.type === 'FunctionDeclaration') {
        return owner.id?.name;
    }
    const declarator = owner.parent;
    return declarator.type === 'VariableDeclarator' && declarator.id.type === 'Identifier'
        ? declarator.id.name
        : undefined;
}
