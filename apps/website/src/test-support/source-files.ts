import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface SourceFile {
    content: string;
    path: string;
}

const sourceRoot = join(import.meta.dir, '..');

export function readAppSourceFiles() {
    return listSourceFiles(sourceRoot).map((path) => ({
        content: readFileSync(path, 'utf8'),
        path: relative(sourceRoot, path).split('\\').join('/'),
    }));
}

const listSourceFiles: (dir: string) => string[] = (dir) => {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            return entry.name === 'test-support' ? [] : listSourceFiles(path);
        }
        if (!/\.tsx?$/.test(entry.name) || /\.(test|spec)\.tsx?$/.test(entry.name)) {
            return [];
        }
        return [path];
    });
};
