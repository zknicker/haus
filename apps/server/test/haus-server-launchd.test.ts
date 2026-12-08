import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const launchdRoot = fileURLToPath(new URL('../launchd/', import.meta.url));

test('ships launchd services that plutil accepts and that carry no environment of their own', () => {
    const plists = ['server', 'tunnel'].map((service) => {
        const path = join(launchdRoot, `com.haus.${service}.plist`);
        const converted = Bun.spawnSync(['/usr/bin/plutil', '-convert', 'json', '-o', '-', path], {
            stderr: 'pipe',
            stdout: 'pipe',
        });
        expect(converted.exitCode).toBe(0);
        return JSON.parse(converted.stdout.toString()) as Record<string, unknown>;
    });

    expect(plists.map((plist) => plist.EnvironmentVariables)).toEqual([undefined, undefined]);
});
