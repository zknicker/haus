import { googleSignInLinkSchema } from '@haus/api';
import {
    antigravityLoginEnvironment,
    type antigravityLoginFolder,
    holdsLogin,
} from './antigravity-login-folder.ts';

const outputMax = 64 * 1024;
const reasonMax = 200;

export interface AntigravityLoginTimes {
    readonly checkMs: number;
    readonly linkMs: number;
    readonly totalMs: number;
}

export const antigravityLoginTimes: AntigravityLoginTimes = {
    checkMs: 60 * 1000,
    linkMs: 60 * 1000,
    totalMs: 14 * 60 * 1000,
};

export function startAntigravityLogin(input: {
    command: readonly string[];
    folder: ReturnType<typeof antigravityLoginFolder>;
    onLink: (link: string) => void;
    times: AntigravityLoginTimes;
}) {
    const child = Bun.spawn(
        [
            ...input.command,
            'acp',
            '--login',
            '--disable-telemetry',
            `--gemini-dir=${input.folder.geminiDir}`,
        ],
        {
            cwd: input.folder.home,
            env: antigravityLoginEnvironment(input.folder.home),
            stderr: 'ignore',
            stdin: 'pipe',
            stdout: 'pipe',
        }
    );
    let output = '';
    let code: string | null = null;
    let linked = false;
    let stopped: string | null = null;

    const stop = (reason: string) => {
        stopped ??= reason;
        child.kill('SIGKILL');
    };
    const total = setTimeout(stop, input.times.totalMs, 'The sign-in expired. Start it again.');
    let step = setTimeout(
        stop,
        input.times.linkMs,
        "Google's sign-in did not start in time. Try again."
    );

    const read = async () => {
        const decoder = new TextDecoder();
        for await (const chunk of child.stdout) {
            output = `${output}${decoder.decode(chunk, { stream: true })}`.slice(-outputMax);
            const printed = linked ? undefined : /https?:\/\/\S+(?=\s)/u.exec(output)?.[0];
            if (printed) {
                const link = googleSignInLinkSchema.safeParse(printed);
                if (!link.success) {
                    stop("Google's sign-in gave a link Haus does not recognize.");
                    return;
                }
                linked = true;
                clearTimeout(step);
                input.onLink(link.data);
            }
        }
    };

    const finish = async () => {
        await read();
        const exitCode = await child.exited;
        clearTimeout(total);
        clearTimeout(step);
        if (stopped) {
            throw new Error(stopped);
        }
        if (exitCode !== 0 || !(await holdsLogin(input.folder.token))) {
            throw new Error(failureReason(output, code));
        }
    };

    return {
        finished: finish(),
        stop,
        submit(answer: string) {
            if (code !== null || !linked) {
                return;
            }
            code = answer;
            clearTimeout(step);
            step = setTimeout(
                stop,
                input.times.checkMs,
                'Google did not answer in time. Start the sign-in again.'
            );
            child.stdin.write(`${answer}\n`);
            child.stdin.end();
        },
    };
}

function failureReason(output: string, code: string | null) {
    if (/invalid_grant|malformed auth code/iu.test(output)) {
        return 'Google did not accept that code. Try again with a new one.';
    }
    const reason = /couldn't log in: (.+)/u.exec(output)?.[1]?.replace(/https?:\/\/\S+/gu, '');
    return reason && !(code && reason.includes(code))
        ? `Google did not sign in: ${reason.trim().slice(0, reasonMax)}`
        : "Google's sign-in stopped before it finished. Start it again.";
}
