const NOVA = 'apps/nova';
const GALLERY = 'experiments/haus-metal';
const KIT = 'packages/haus-kit';
const DIGITS = /^\d+$/u;
const IDENTIFIER = /^[A-Za-z_]\w*$/u;
const SWITCH = { switch: 'toggle' };

const ref = (spec, fallback) => {
    const [path, name = fallback] = spec.split('#');
    return { path, name };
};
const bind = (odinSpec, swiftSpec, aliases = {}, sentinel = null) => {
    const odin = ref(odinSpec);
    return { odin, swift: ref(swiftSpec, odin.name), aliases, sentinel };
};
const ODIN_END = new Set([',', '}']);
const SWIFT_END = new Set([',', ';', '}', '(']);

const gallery = `${GALLERY}/gallery/catalog/catalog.odin`;
const command = `${GALLERY}/Sources/Gallery/command.swift`;
const canvas = `${KIT}/ui/canvas.odin`;
const scene = `${KIT}/Sources/HausKit/display-scene.swift`;
const actions = `${KIT}/Sources/HausKit/message-actions.swift`;
const novaScene = `${NOVA}/Sources/Nova/scene.swift`;
export const strataContracts = [
    bind(`${NOVA}/shell/shell.odin#Action`, novaScene),
    bind(`${NOVA}/shell/tabs.odin#Tab_Mark`, `${NOVA}/Sources/Nova/tab-marks.swift#TabMark`),
    bind(
        `${NOVA}/features/sections/sections.odin#Route`,
        `${NOVA}/Sources/NovaClient/sections.swift#Section`,
        { work: 'issues' },
        { name: 'None', value: -1 }
    ),
    bind(`${NOVA}/features/home/home.odin#Picker`, `${NOVA}/Sources/NovaClient/home.swift`),
    bind(`${KIT}/ui/message-panel.odin#Message_Mode`, `${actions}#Mode`),
    bind(`${KIT}/ui/message-panel.odin#Message_Action`, `${actions}#Choice`, { panel: 'picker' }),
    bind(`${gallery}#Action`, command),
    bind(`${gallery}#Input`, command),
    bind(`${gallery}#Copy`, command),
    bind(
        `${GALLERY}/gallery/features/61-feedback/saving.odin#Save_Notice`,
        `${GALLERY}/Sources/Gallery/feedback.swift#SaveNotice`
    ),
    bind(`${canvas}#Menu_Decoration`, `${command}#MenuDecoration`),
    bind(`${canvas}#Kind`, scene),
    bind(`${canvas}#Role`, `${scene}#ControlRole`, SWITCH),
    bind(
        `${KIT}/ui/control-appearance.odin#Control_Appearance`,
        `${KIT}/Sources/HausKit/control-paint.swift#ControlAppearance`,
        SWITCH
    ),
];

export function strataBridge(files, contracts = strataContracts) {
    return contracts.flatMap(({ odin, swift, aliases, sentinel }) => {
        const left = load(files, odin, 'Odin', odinCases);
        const right = load(files, swift, 'Swift', swiftCases);
        if (left.problem || right.problem) {
            return [left.problem, right.problem].filter(Boolean);
        }
        if (sentinel) {
            const [first] = left.items;
            if (first.name !== sentinel.name || first.value !== sentinel.value) {
                return [
                    {
                        path: odin.path,
                        line: first.line,
                        message: `${odin.name} must start with ${sentinel.name} = ${sentinel.value} for an absent Swift selection.`,
                    },
                ];
            }
        }
        return compare(
            odin,
            swift,
            aliases,
            sentinel ? left.items.slice(1) : left.items,
            right.items
        );
    });
}

function compare(odin, swift, aliases, odinItems, swiftItems) {
    const key = (name) => name.replaceAll('_', '').toLowerCase();
    const show = (side, item) =>
        item ? `${item.name} = ${item.value} (${side.path}:${item.line})` : `none (${side.path})`;
    for (let at = 0; at < Math.max(odinItems.length, swiftItems.length); at += 1) {
        const [a, b] = [odinItems[at], swiftItems[at]];
        const name = a && key(a.name);
        const expected = Object.hasOwn(aliases, name) ? aliases[name] : name;
        if (!(a && b) || expected !== key(b.name) || a.value !== b.value) {
            const owner = b ? swift : odin;
            return [
                {
                    path: owner.path,
                    line: (b ?? a).line,
                    message: `${odin.name} case ${at}: Odin ${show(odin, a)} but Swift ${show(swift, b)}. Keep name, order and value identical.`,
                },
            ];
        }
    }
    return [];
}

function load(files, side, kind, parse) {
    try {
        const tokens = files.get(side.path);
        if (!tokens) {
            throw problem('file is missing from the lint input', 1);
        }
        const items = parse(tokens, side.name);
        return items.length > 0 ? { items } : fail(tokens, 0, 'has no cases');
    } catch (error) {
        if (!error.problem) {
            throw error;
        }
        return {
            problem: {
                path: side.path,
                line: error.line,
                message: `${kind} ${side.name}: ${error.message}. Use plain Int32 cases with decimal values.`,
            },
        };
    }
}

function odinCases(tokens, name) {
    let at = expect(tokens, locate(tokens, [name, ':', ':', 'enum']), 'i32', '{');
    const items = [];
    while (tokens[at]?.text !== '}') {
        const { item, next } = readItem(tokens, at, items, false);
        items.push(item);
        if (tokens[next]?.text !== ',') {
            expect(tokens, next, '}');
            break;
        }
        at = next + 1;
    }
    return items;
}

function swiftCases(tokens, name) {
    let at = expect(tokens, locate(tokens, ['enum', name]), ':', 'Int32');
    while (tokens[at]?.text === ',') {
        at += 2;
    }
    at = expect(tokens, at, '{');
    const items = [];
    for (let depth = 1; depth > 0;) {
        const text = tokens[at]?.text ?? fail(tokens, at, 'enum is not closed');
        if (depth === 1 && text === 'case') {
            at = readCases(tokens, at + 1, items);
        } else {
            if (text === '{') {
                depth += 1;
            } else if (text === '}') {
                depth -= 1;
            }
            at += 1;
        }
    }
    return items;
}

function readCases(tokens, start, items) {
    let at = start;
    let comma = true;
    while (comma) {
        const { item, next } = readItem(tokens, at, items, true);
        items.push(item);
        comma = tokens[next]?.text === ',';
        at = comma ? next + 1 : next;
    }
    return tokens[at]?.text === '(' ? fail(tokens, at, 'case has an associated value') : at;
}

function readItem(tokens, at, items, swift) {
    const token = tokens[at];
    const name = swift ? token?.text.replace(/^`(\w+)`$/u, '$1') : token?.text;
    if (!name || !IDENTIFIER.test(name)) {
        fail(tokens, at, `unsupported case ${name ?? 'at end of file'}`);
    }
    let value = (items.at(-1)?.value ?? -1) + 1;
    let next = at + 1;
    if (tokens[next]?.text === '=') {
        ({ value, next } = readValue(tokens, next + 1, name));
    }
    const [last, end] = [tokens[next - 1], tokens[next]];
    if (end?.line === last.line && !(swift ? SWIFT_END : ODIN_END).has(end.text)) {
        fail(tokens, next, `case ${name} has unsupported expression at ${end.text}`);
    }
    return { item: { name, value, line: token.line }, next };
}

function readValue(tokens, at, name) {
    const negative = tokens[at]?.text === '-';
    const digits = tokens[negative ? at + 1 : at]?.text ?? '';
    if (!DIGITS.test(digits)) {
        fail(tokens, at, `case ${name} has unsupported value ${digits}`);
    }
    return { value: negative ? -Number(digits) : Number(digits), next: at + (negative ? 2 : 1) };
}

function hits(tokens, words) {
    return tokens.flatMap((_, at) =>
        words.every((word, offset) => tokens[at + offset]?.text === word) ? at : []
    );
}

function locate(tokens, words) {
    const found = hits(tokens, words);
    if (found.length !== 1) {
        const [, again] = found;
        throw problem(
            again ? 'declared more than once' : 'declaration not found',
            tokens[again]?.line ?? 1
        );
    }
    return found[0] + words.length;
}

function expect(tokens, at, ...words) {
    const miss = words.findIndex((word, offset) => tokens[at + offset]?.text !== word);
    return miss < 0 ? at + words.length : fail(tokens, at + miss, `expected ${words[miss]}`);
}

function fail(tokens, at, message) {
    throw problem(message, (tokens[at] ?? tokens.at(-1))?.line ?? 1);
}

const problem = (message, line) => Object.assign(new Error(message), { line, problem: true });
