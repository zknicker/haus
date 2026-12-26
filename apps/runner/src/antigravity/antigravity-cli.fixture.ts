import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const googleLink =
    'https://accounts.google.com/o/oauth2/auth?client_id=c&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&state=state-1';
export const goodCode = '4/good-code';

export function antigravityCli(mode: 'other-link' | 'signed-out' | 'silent' | 'works' = 'works') {
    return [process.execPath, import.meta.path, mode];
}

export const usageReply = {
    command: {
        data: {
            groups: [
                {
                    buckets: [
                        {
                            id: 'gemini-weekly',
                            remaining_fraction: 0.868,
                            reset_time: '2026-12-28T16:42:11Z',
                            window: 'weekly',
                        },
                        { id: 'gemini-5h', remaining_fraction: 1, window: '5h' },
                    ],
                },
                { buckets: [{ id: '3p-weekly', remaining_fraction: 0.5, window: 'weekly' }] },
            ],
        },
    },
};

if (import.meta.main) {
    const [mode, command] = process.argv.slice(2);
    if (command === 'usage') {
        if (mode === 'signed-out') {
            console.error('Error: Please sign in to view account usage.');
            process.exit(1);
        }
        console.log(JSON.stringify(usageReply));
        process.exit(0);
    }
    writeFileSync(
        'seen.json',
        JSON.stringify({ args: process.argv.slice(3), env: process.env, pid: process.pid })
    );
    if (mode === 'silent') {
        setInterval(() => undefined, 1000);
    } else {
        const link =
            mode === 'other-link' ? 'https://accounts.example.com/o/oauth2/auth' : googleLink;
        console.log(
            `Open this link in a browser to log in with Google:\n\n  ${link}\n\nThen paste:`
        );
        for await (const line of console) {
            if (line !== goodCode) {
                console.log(
                    `couldn't log in: token exchange failed: oauth2: "invalid_grant" "Malformed auth code."`
                );
                process.exit(1);
            }
            const geminiDir = process.argv.at(-1)?.replace('--gemini-dir=', '') ?? '';
            const token = join(geminiDir, 'antigravity-cli/antigravity-oauth-token');
            mkdirSync(dirname(token), { recursive: true });
            writeFileSync(token, 'stand-in login', { mode: 0o600 });
            process.exit(0);
        }
    }
}
