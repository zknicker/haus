import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export const stampFor = (date = new Date()) =>
    date.toISOString().replace('T', '-').replaceAll(':', '-').replace('.', '-').replace('Z', '');

export const mkUniqueResultsDir = async (parentDir, stamp) => {
    await mkdir(parentDir, { recursive: true });
    for (let attempt = 1; ; attempt += 1) {
        const name = attempt === 1 ? stamp : `${stamp}-${attempt}`;
        const dir = path.join(parentDir, name);
        try {
            await mkdir(dir);
            return dir;
        } catch (error) {
            if (error.code !== 'EEXIST') {
                throw error;
            }
        }
    }
};
