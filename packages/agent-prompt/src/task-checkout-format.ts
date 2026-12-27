/**
 * The checkout Haus runs for a Task's `--repo` before its session's first turn,
 * as that turn's opening lines.
 */
export function composeTaskCheckout(input: { output: string; ref: string | null; repo: string }) {
    const what = `${input.repo}${input.ref ? ` at ${input.ref}` : ''}`;
    return `[Haus task checkout] Haus checked out ${what} for you with \`${taskCheckoutCommand(input)}\`:\n${input.output.trim()}`;
}

export function taskCheckoutCommand(input: { ref: string | null; repo: string }) {
    return `haus repo checkout ${input.repo}${input.ref ? ` --ref ${shellQuoted(input.ref)}` : ''}`;
}

function shellQuoted(value: string) {
    return /^[\w./@-]+$/u.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
}
