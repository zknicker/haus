import { type DeclaredSetup, readDeclaredCommands } from './declared-commands.ts';
import type { LiveSetup, SetupEnd, WorkspaceSetups } from './setups.ts';
import type { WorkspaceTarget } from './workspace-process.ts';

export interface CheckoutSetup {
    created: boolean;
    signal: AbortSignal;
    target: WorkspaceTarget;
    waitMs: number;
}

export async function setUpCheckout(setups: WorkspaceSetups, input: CheckoutSetup) {
    const { problems, setup } = await readDeclaredCommands(input.target.path);
    const lines = [
        ...(input.created ? problems : []),
        ...(setup === null ? [] : await setupLines(setups, setup, input)),
    ];
    return lines.length > 0 ? lines.join('\n') : null;
}

async function setupLines(setups: WorkspaceSetups, setup: DeclaredSetup, input: CheckoutSetup) {
    const { path, repository } = input.target;
    const startedAt = Date.now();
    let live: LiveSetup | null;
    try {
        live = input.created ? await setups.start(input.target, setup) : setups.live(path);
    } catch (cause) {
        const why = cause instanceof Error ? cause.message : String(cause);
        return [`Haus could not start the setup in ${setup.file}: ${why}`];
    }
    if (live === null) {
        const earlier = await setups.state(path, setup);
        if (earlier.state === 'done') {
            return [`Haus already ran the setup in ${setup.file} there.`];
        }
        return earlier.state === 'failed' ? [failedText(setup, earlier)] : [];
    }
    const end = await finishedWithin(live, input);
    if (end === null) {
        return [
            `Haus is still running the setup in ${setup.file} there, so dependencies may be missing for now. \`haus repo checkout ${repository}\` waits for it and shows how it ended.`,
        ];
    }
    return [
        end.state === 'done'
            ? `Haus ran the setup in ${setup.file} there, and it finished in ${duration(Date.now() - startedAt)}.`
            : failedText(setup, end),
    ];
}

function failedText(setup: DeclaredSetup, end: Extract<SetupEnd, { state: 'failed' }>) {
    const how = end.exitCode === null ? 'did not finish' : `failed with exit code ${end.exitCode}`;
    const text = `Haus ran the setup in ${setup.file} there, and it ${how}, so dependencies may be missing.`;
    return end.tail ? `${text} Its last lines:\n${end.tail}` : text;
}

function duration(ms: number) {
    const seconds = Math.max(1, Math.round(ms / 1000));
    return seconds < 120 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

async function finishedWithin(live: LiveSetup, { signal, waitMs }: CheckoutSetup) {
    const { promise: gaveUp, resolve } = Promise.withResolvers<null>();
    const giveUp = () => resolve(null);
    const timer = setTimeout(giveUp, Math.max(0, waitMs));
    signal.addEventListener('abort', giveUp, { once: true });
    if (signal.aborted) {
        giveUp();
    }
    try {
        return await Promise.race([live.finished, gaveUp]);
    } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', giveUp);
    }
}
