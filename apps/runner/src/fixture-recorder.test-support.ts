import { appendFileSync, writeFileSync } from 'node:fs';

export function fixtureRecorder(fixturesDir: URL) {
    const name = process.env.HAUS_RECORD_FIXTURE;
    const file = name ? new URL(`${name}.jsonl`, fixturesDir) : null;
    let started = false;
    return {
        write(value: unknown) {
            if (!file) {
                return;
            }
            if (!started) {
                writeFileSync(file, '');
                started = true;
            }
            appendFileSync(file, `${JSON.stringify(value)}\n`);
        },
    };
}
