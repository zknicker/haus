export function keyName(node) {
    return node.key?.name ?? node.key?.value;
}

export function calleeName({ callee }) {
    return callee.type === 'MemberExpression' ? callee.property.name : callee.name;
}
