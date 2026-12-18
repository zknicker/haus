import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    prepareDevObjectStorage,
    reserveDevObjectStoragePort,
    waitForDevObjectStorage,
} from '../../../../scripts/dev-object-storage.mjs';

const env = {
    ...process.env,
    HAUS_ARTIFACT_R2_ACCESS_KEY_ID: randomUUID(),
    HAUS_ARTIFACT_R2_BUCKET: 'nova-comparison',
    HAUS_ARTIFACT_R2_SECRET_ACCESS_KEY: randomUUID(),
    HAUS_ENABLE_ARTIFACT_STORAGE: 'true',
    HAUS_OBJECT_STORAGE_ROOT: mkdtempSync(join(tmpdir(), 'nova-drive-')),
};
delete env.HAUS_ARTIFACT_R2_SESSION_TOKEN;
const storage = prepareDevObjectStorage(env, await reserveDevObjectStoragePort());
const gateway = spawn(storage.executable, storage.args, {
    env: storage.env,
    stdio: 'inherit',
});
try {
    await waitForDevObjectStorage(storage, gateway);
    const runner = Bun.spawn(
        [process.execPath, 'e2e/run-playwright.ts', ...process.argv.slice(2)],
        {
            env: { ...env, HAUS_ARTIFACT_R2_ENDPOINT: storage.endpoint },
            stderr: 'inherit',
            stdout: 'inherit',
        }
    );
    process.exitCode = await runner.exited;
} finally {
    gateway.kill();
}
