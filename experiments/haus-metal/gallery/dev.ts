import { mkdirSync, mkdtempSync, watch } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { background: { type: 'boolean' } } });
mkdirSync('.build', { recursive: true });
const session = mkdtempSync(resolve('.build/live-'));
const position = resolve(session, 'position.json');
let slot = 0;
let preview: ReturnType<typeof launch> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let building = false;
let changed = false;

function launch(output: string, background: boolean) {
    const binary = resolve(output, 'Haus Gallery.app/Contents/MacOS/Gallery');
    const child = Bun.spawn([binary, '--preview', ...(background ? ['--background'] : [])], {
        env: { ...process.env, GALLERY_POSITION: position },
        stdin: 'pipe',
        stdout: 'inherit',
        stderr: 'inherit',
    });
    child.exited.then((code) => {
        if (code !== 75) {
            process.exit(code);
        }
    });
    return child;
}

async function rebuild() {
    if (building) {
        changed = true;
        return;
    }
    building = true;
    do {
        changed = false;
        const output = resolve(session, String(slot));
        preview?.stdin.write('Building\n');
        preview?.stdin.flush();
        const start = performance.now();
        const build = Bun.spawn(['gallery/build.sh', '--preview', output], {
            stdout: 'inherit',
            stderr: 'inherit',
        });
        const code = await build.exited;
        if (code === 76) {
            changed = true;
        }
        if (changed) {
            continue;
        }
        if (code !== 0) {
            console.error('Build failed. Waiting for an edit.');
            preview?.stdin.write('Build failed\n');
            preview?.stdin.flush();
            continue;
        }
        if (preview) {
            preview.stdin.write('Reload\n');
            await preview.stdin.flush();
            if ((await preview.exited) !== 75) {
                return;
            }
        }
        const background = values.background === true || preview !== undefined;
        preview = launch(output, background);
        slot = 1 - slot;
        console.log(
            'Gallery live',
            preview.pid,
            Math.round(performance.now() - start),
            'ms',
            output
        );
    } while (changed);
    building = false;
}

function schedule() {
    clearTimeout(timer);
    timer = setTimeout(rebuild, 350);
}

for (const path of [
    'gallery',
    'Sources/Gallery',
    '../../packages/haus-kit',
    '../../apps/server/src/development/seed-avatars',
    '../../apps/server/src/development/seed-attachments',
]) {
    watch(path, { recursive: true }, schedule);
}
for (const path of ['info.plist', 'gallery.sh', '../../apps/computer/assets/AppIcon.icns']) {
    watch(path, schedule);
}
await rebuild();
