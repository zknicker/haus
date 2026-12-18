const space = /\s+/uy;
const word = /[\p{L}\p{N}_]+/uy;
const ticked = /`[^`\n]+`/uy;

export function nativeTokens(filename, code) {
    const swift = filename.endsWith('.swift');
    const tokens = [];
    let line = 1;
    let i = 0;
    while (i < code.length) {
        const skipped = trivia(code, i);
        const end = skipped > i ? skipped : tokenEnd(code, i, swift);
        if (skipped === i) {
            tokens.push({ text: code.slice(i, end), line });
        }
        for (let k = i; k < end; k++) {
            line += code.charCodeAt(k) === 10 ? 1 : 0;
        }
        i = end;
    }
    return tokens;
}

function match(re, code, i) {
    re.lastIndex = i;
    return re.test(code) ? re.lastIndex : i;
}

function tokenEnd(code, i, swift) {
    const end = Math.max(literal(code, i, swift), match(ticked, code, i), match(word, code, i));
    return end > i ? end : i + (code.codePointAt(i) > 0xff_ff ? 2 : 1);
}

function trivia(code, i) {
    if (code.startsWith('//', i)) {
        const end = code.indexOf('\n', i);
        return end === -1 ? code.length : end;
    }
    if (!code.startsWith('/*', i)) {
        return match(space, code, i);
    }
    let depth = 0;
    let k = i;
    do {
        const open = code.startsWith('/*', k);
        const close = code.startsWith('*/', k);
        depth += open ? 1 : 0;
        depth -= close ? 1 : 0;
        k += open || close ? 2 : 1;
    } while (k < code.length && depth > 0);
    return k;
}

function literal(code, i, swift) {
    let j = i;
    while (swift && code[j] === '#') {
        j++;
    }
    const hashes = code.slice(i, j);
    const q = code[j];
    if (!(swift ? q === '"' : '"\'`'.includes(q))) {
        return i;
    }
    const raw = !swift && q === '`';
    const triple = swift && code.startsWith('"""', j);
    const quote = triple ? '"""' : q;
    const escape = raw ? '' : `\\${hashes}`;
    return quoted(code, j + quote.length, quote + hashes, escape, triple || raw);
}

function quoted(code, from, close, escape, multiline) {
    let k = from;
    while (k < code.length) {
        if (escape && code.startsWith(escape, k)) {
            k += escape.length + 1;
        } else if (code.startsWith(close, k)) {
            return k + close.length;
        } else if (!multiline && code[k] === '\n') {
            return k;
        } else {
            k++;
        }
    }
    return code.length;
}
