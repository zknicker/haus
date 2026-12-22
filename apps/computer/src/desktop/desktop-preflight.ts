import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { consoleRefusal } from './console-session.ts';

const run = promisify(execFile);
const readTimeoutMs = 10_000;
const ioregBufferBytes = 16 * 1024 * 1024;

const displaySleepScript = [
    "ObjC.import('CoreGraphics');",
    'const display = $.CGMainDisplayID();',
    "display === 0 ? 'none' : String($.CGDisplayIsAsleep(display));",
].join(' ');

async function readConsole(signal: AbortSignal) {
    const ioreg = await run('/usr/sbin/ioreg', ['-n', 'Root', '-d1', '-a'], {
        maxBuffer: ioregBufferBytes,
        signal,
        timeout: readTimeoutMs,
    });
    return consoleRefusal(ioreg.stdout, currentUid());
}

async function isAsleep(signal: AbortSignal) {
    const display = await run(
        '/usr/bin/osascript',
        ['-l', 'JavaScript', '-e', displaySleepScript],
        {
            signal,
            timeout: readTimeoutMs,
        }
    );
    return displayAsleep(display.stdout);
}

async function wake(signal: AbortSignal) {
    await run('/usr/bin/caffeinate', ['-u', '-t', '2'], { signal });
}

export async function prepareScreen(signal: AbortSignal, screen = { readConsole, isAsleep, wake }) {
    const refusal = await screen.readConsole(signal);
    if (refusal === 'no-session' || refusal === 'switched-out') {
        return refusal;
    }
    if (refusal === 'locked' || (await screen.isAsleep(signal))) {
        await screen.wake(signal);
        signal.throwIfAborted();
        return screen.readConsole(signal);
    }
    return null;
}

export function displayAsleep(output: string) {
    return output.trim() === '1';
}

function currentUid() {
    if (!process.getuid) {
        throw new Error('Computer use runs on macOS Devices.');
    }
    return process.getuid();
}
