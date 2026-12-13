import { watch } from 'node:fs';

export async function untilFileEvent(directory: string, condition: () => Promise<boolean>) {
    const { promise, reject, resolve } = Promise.withResolvers<void>();
    const check = () => condition().then((holds) => holds && resolve(), reject);
    const watcher = watch(directory, { persistent: false }, () => {
        void check();
    });
    watcher.on('error', reject);
    try {
        await check();
        await promise;
    } finally {
        watcher.close();
    }
}
