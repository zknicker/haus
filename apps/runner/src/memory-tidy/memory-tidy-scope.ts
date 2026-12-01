import { posix } from 'node:path';
import { type CallExpr, parse, type Stmt, type Word } from 'sh-syntax';

export function memoryFolder(handle: string) {
    return `drive/agents/${handle}`;
}

export function insideFolder(folder: string, base: string, path: string) {
    if (path.startsWith('/') || path.startsWith('~') || base.startsWith('/')) {
        return false;
    }
    const resolved = posix.normalize(posix.join(base, path));
    return resolved === folder || resolved.startsWith(`${folder}/`);
}

export async function commandInsideFolder(script: string, scope: Scope) {
    const file = await parseScript(script);
    return Boolean(
        file && file.stmts.length > 0 && file.stmts.every((stmt) => stmtInside(stmt, scope))
    );
}

export function patchPaths(patch: string) {
    return [
        ...patch.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gmu),
    ].map((match) => (match[1] ?? '').trim());
}

export function ownDrivePath(handle: string, path: string) {
    const area = `agents/${handle}`;
    const resolved = posix.normalize(path);
    return !path.startsWith('/') && (resolved === area || resolved.startsWith(`${area}/`));
}

interface Scope {
    readonly base: string;
    readonly folder: string;
}

const fileCommands = new Map([
    ['cat', 0],
    ['cp', 0],
    ['diff', 0],
    ['grep', 1],
    ['head', 0],
    ['ls', 0],
    ['mkdir', 0],
    ['mv', 0],
    ['rg', 1],
    ['rm', 0],
    ['rmdir', 0],
    ['tail', 0],
    ['touch', 0],
    ['wc', 0],
]);

function stmtInside(root: Stmt, scope: Scope) {
    const pending: (Stmt | null)[] = [root];
    for (let stmt = pending.pop(); stmt !== undefined; stmt = pending.pop()) {
        if (!stmt?.cmd || stmt.redirs.length > 0 || stmt.background || stmt.coprocess) {
            return false;
        }
        if (stmt.cmd.type === 'BinaryCmd') {
            pending.push(stmt.cmd.x, stmt.cmd.y);
        } else if (!(stmt.cmd.type === 'CallExpr' && callInside(stmt.cmd, scope))) {
            return false;
        }
    }
    return true;
}

function callInside(call: CallExpr, scope: Scope) {
    const words = call.args.map(plainWord);
    const [program, ...args] = words;
    const patterns = program ? fileCommands.get(program) : undefined;
    if (call.assigns.length > 0 || patterns === undefined || words.includes(null)) {
        return false;
    }
    const paths = args
        .filter((arg): arg is string => arg !== null && !arg.startsWith('-') && !/^\d+$/u.test(arg))
        .slice(patterns);
    return (paths.length > 0 ? paths : ['.']).every((path) =>
        insideFolder(scope.folder, scope.base, path)
    );
}

async function parseScript(script: string) {
    try {
        return await parse(script, { keepComments: false });
    } catch {
        return null;
    }
}

function plainWord(word: Word) {
    let value = '';
    for (const part of word.parts) {
        if (part.type === 'Lit' || (part.type === 'SglQuoted' && !part.dollar)) {
            value += part.value;
        } else if (
            part.type === 'DblQuoted' &&
            !part.dollar &&
            part.parts.every((child) => child.type === 'Lit')
        ) {
            value += part.parts.map((child) => (child.type === 'Lit' ? child.value : '')).join('');
        } else {
            return null;
        }
    }
    return value;
}
