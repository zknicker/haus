const kit = 'packages/haus-kit/Sources/HausKit/';
const clients = ['apps/nova/Sources/Nova/', 'experiments/haus-metal/Sources/Gallery/'];
const shared = new Map([
    ['KitCommandSearch', ['matches', 'step', 'commit', 'escape', 'link']],
    ['KitSearchList', ['models', 'init']],
    ['KitControlID', ['init']],
]);
const declaration = new Set(['class', 'struct', 'enum', 'typealias', 'actor', 'protocol']);
const proof = /\/(?:proof|review)(?:-|\.)|(?:^|-)parity\.swift$/u;

export function strataControls(files) {
    const errors = [];
    const owners = new Map();
    const uses = clients.map(() => new Set());
    for (const [path, tokens] of files) {
        const client = clients.findIndex((prefix) => path.startsWith(prefix));
        if (!path.endsWith('.swift') || (client < 0 && !path.startsWith(kit))) {
            continue;
        }
        const example = proof.test(path);
        if (!example) {
            checkIdentity(path, tokens, errors);
        }
        for (const [i, { text, line }] of tokens.entries()) {
            if (!shared.has(text)) {
                continue;
            }
            if (declaration.has(tokens[i - 1]?.text)) {
                if (client >= 0 || owners.has(text)) {
                    errors.push({ path, line, message: `Define ${text} once in Haus Kit.` });
                } else {
                    owners.set(text, { path, line });
                }
            } else if (client >= 0 && !example) {
                const member = calledMember(tokens, i);
                if (member) {
                    uses[client].add(text + '.' + member);
                }
            }
        }
    }
    return errors.concat(checkOwners(owners, uses));
}

function calledMember(tokens, i) {
    if (tokens[i + 1]?.text === '(') {
        return 'init';
    }
    return tokens[i + 1]?.text === '.' && tokens[i + 3]?.text === '(' ? tokens[i + 2]?.text : null;
}

function checkIdentity(path, tokens, errors) {
    for (const [i, { text, line }] of tokens.entries()) {
        if (
            path.startsWith(clients[1]) &&
            text === 'current' &&
            tokens[i + 1]?.text === '.' &&
            tokens[i + 2]?.text === 'title'
        ) {
            errors.push({
                path,
                line,
                message: 'Route Gallery behavior by StoryID, independent of display copy.',
            });
        }
        if (
            (text === 'var' && ['controlID', 'id'].includes(tokens[i + 1]?.text)) ||
            (text === 'func' && tokens[i + 1]?.text === 'identifier')
        ) {
            const offending = labelInIdentity(tokens, i);
            if (offending) {
                errors.push({
                    path,
                    line: offending.line,
                    message:
                        'Use KitControlID with a stable action or entity key. A label may change.',
                });
            }
        }
    }
}

function checkOwners(owners, uses) {
    const errors = [];
    for (const [name, methods] of shared) {
        const owner = owners.get(name);
        if (!owner) {
            errors.push({ path: kit, line: 1, message: `Missing shared ${name} declaration.` });
        } else {
            for (const [i, used] of uses.entries()) {
                const missing = methods.filter((method) => !used.has(name + '.' + method));
                if (
                    name === 'KitSearchList'
                        ? missing.length === methods.length
                        : missing.length > 0
                ) {
                    errors.push({
                        ...owner,
                        message: `Use ${name} in ${clients[i]} for the shared interaction (${missing.join(', ')}).`,
                    });
                }
            }
        }
    }
    return errors;
}

function labelInIdentity(tokens, start) {
    let depth = 0;
    for (let i = start + 2; i < tokens.length; i++) {
        const token = tokens[i];
        if (token.text === '{') {
            depth++;
        } else if (depth === 0 && ['=', 'var', 'let', 'func', '}'].includes(token.text)) {
            break;
        } else if (token.text === '}') {
            depth--;
            if (depth === 0) {
                break;
            }
        } else if (
            depth > 0 &&
            (token.text === 'title' || /\\#*\([^)]*\btitle\b/u.test(token.text))
        ) {
            return token;
        }
    }
}
