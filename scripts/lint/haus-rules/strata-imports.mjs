const BASE = ['core:', 'base:'];
const IO = new Set(['os', 'net', 'sys', 'dynlib', 'thread']);
const KINDS = new Set(['typealias', 'struct', 'class', 'enum', 'protocol', 'var', 'func', 'let']);
const GALLERY = 'experiments/haus-metal/gallery/';
const UI = [
    'AppKit',
    'SwiftUI',
    'UIKit',
    'Cocoa',
    'Metal',
    'MetalKit',
    'QuartzCore',
    'WebKit',
    'HausKit',
    'Display',
    'Bridge',
    'Nova',
    'Gallery',
];
const APP = ['Nova', 'NovaClient', 'Bridge', 'HausAppModel', 'HausTransport'];

const ODIN = [
    ['apps/nova/features/', 'Nova feature', ['kit:ui'], BASE],
    ['apps/nova/shell/', 'Nova shell', ['kit:ui'], [...BASE, 'feature:']],
    [`${GALLERY}features/`, 'Gallery story', ['kit:ui', 'gallery:catalog'], BASE],
    [`${GALLERY}catalog/`, 'Gallery catalog', ['kit:ui'], BASE],
    [`${GALLERY}shell/`, 'Gallery shell', ['kit:ui', 'gallery:catalog', 'registry:examples'], BASE],
    ['packages/haus-kit/ui/', 'Haus Kit', [], BASE],
];

const SWIFT = [
    ['apps/nova/Sources/NovaClient/', 'NovaClient', UI, 'Keep the client independent of rendering'],
    [
        'apps/nova/Tests/NovaClientTests/',
        'NovaClient tests',
        UI,
        'Keep the client independent of rendering',
    ],
    [
        'apps/nova/Sources/Nova/',
        'Nova host',
        ['HausTransport', 'HausAppModel', 'Gallery'],
        'Reach the Server through NovaClient',
        true,
    ],
    [
        'packages/haus-kit/Sources/',
        'Haus Kit',
        [...APP, 'Gallery', 'HausModels'],
        'Pass typed values into Kit',
        true,
    ],
    [
        'experiments/haus-metal/Sources/Gallery/',
        'Gallery',
        [...APP, 'HausModels'],
        'Use local Gallery fixtures',
        true,
    ],
];

export function strataImports(files) {
    const errors = [];
    for (const [path, tokens] of files) {
        if (path.endsWith('.odin')) {
            errors.push(...checkOdin(path, tokens));
        } else if (path.endsWith('.swift')) {
            errors.push(...checkSwift(path, tokens));
        }
    }
    return errors;
}

function checkOdin(path, tokens) {
    const scope = ODIN.find(([prefix]) => path.startsWith(prefix));
    if (!scope) {
        return [];
    }
    const errors = [];
    for (const [i, { text, line }] of tokens.entries()) {
        if (text !== 'import') {
            continue;
        }
        const spec = unquote(tokens[i + 1]?.text) ?? unquote(tokens[i + 2]?.text);
        const message = odinMessage(scope, tokens[i - 1]?.text === 'foreign', spec);
        if (message) {
            errors.push({ path, line, message });
        }
    }
    return errors;
}

function unquote(text) {
    const quote = text?.[0];
    if (text?.length > 1 && (quote === '"' || quote === '`') && text.at(-1) === quote) {
        return text.slice(1, -1);
    }
    return null;
}

function odinMessage([, label, exact, prefixes], foreign, spec) {
    if (foreign) {
        return `${label} may not use foreign import; keep native bindings in Swift or Kit.`;
    }
    if (spec === null) {
        return `${label} imports must use a quoted "collection:package" path.`;
    }
    const path = spec.startsWith('core:') ? spec.slice(5).split(/[/\\]/u) : [];
    if (IO.has(path.find((part) => part && part !== '.'))) {
        return `${label} may not import "${spec}"; frame rendering does no I/O.`;
    }
    const escapes = spec.split(/[/:\\]/u).includes('..') || spec.includes('\\');
    const listed =
        exact.includes(spec) || prefixes.some((p) => spec.length > p.length && spec.startsWith(p));
    if (!escapes && listed) {
        return null;
    }
    return `${label} may not import "${spec}"; allowed: ${[...exact, ...prefixes.map((p) => `${p}*`)].join(', ')}.`;
}

function checkSwift(path, tokens) {
    const scope = SWIFT.find(([prefix]) => path.startsWith(prefix));
    if (!scope) {
        return [];
    }
    const [, label, denied, reason, offline] = scope;
    const errors = [];
    for (const [i, { text, line }] of tokens.entries()) {
        if (offline && (text === 'URLSession' || text === '`URLSession`')) {
            errors.push({
                path,
                line,
                message: `${label} may not use URLSession. Keep Server requests in the client.`,
            });
        }
        if (text !== 'import' || tokens[i - 1]?.text === '.') {
            continue;
        }
        const at = i + (KINDS.has(tokens[i + 1]?.text) ? 2 : 1);
        const module = tokens[at]?.text.replaceAll('`', '');
        if (denied.includes(module) || (offline && module === 'Network')) {
            errors.push({ path, line, message: `${label} may not import ${module}. ${reason}.` });
        }
    }
    return errors;
}
