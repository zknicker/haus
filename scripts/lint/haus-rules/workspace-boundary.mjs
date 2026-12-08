import { posix } from 'node:path';
import { importSourceVisitors, isTestPath, repoPath } from './rule-scope.mjs';

const workspace = /(?:^|\/)((apps|packages)\/[^/]+)(?:\/|$)/u;
const appSource = /(?:^|\/)apps\/website\/(?:src|electron)\//u;
const appPackage = /^@haus\/(server|computer|runner|website)(?:\/|$)/u;
const hausRouter = /(?:^|\/)apps\/server\/src\/haus-api\/router\.ts$/u;

const sourceZones = [
    ['app', appSource],
    ['server', /(?:^|\/)apps\/server\//u],
    ['computer', /(?:^|\/)apps\/computer\//u],
    ['runner', /(?:^|\/)apps\/runner\//u],
    ['package', /(?:^|\/)packages\/[^/]+\//u],
];

export const workspaceBoundary = {
    meta: {
        type: 'problem',
        messages: {
            app: 'The App reaches Server only over tRPC and never imports Server, Computer, or runner source. Share contracts through @haus/api. The one exception is `import type { HausRouter }` from apps/server/src/haus-api/router.ts.',
            server: 'Server never imports App, Computer, or runner source. It reaches Computer and the runner over their wire protocols. Share contracts through @haus/api.',
            computer:
                'Computer never imports Server, App, or runner source. It reaches Server over its Computer link and the runner over the runner protocol. Share contracts through @haus/api.',
            runner: 'The runner never imports App or Computer source. It reaches Haus only through its scoped API. Share contracts through @haus/api.',
            package:
                'A package never imports app source. Move the shared code into a package; contracts belong in @haus/api.',
            packagePath:
                'Import a workspace package by its name (@haus/<name>), never by a relative path into its source.',
        },
    },
    create(context) {
        const path = repoPath(context);
        const zone = sourceZones.find(([, pattern]) => pattern.test(path))?.[0];
        if (!zone || isTestPath(path)) {
            return {};
        }
        const home = workspace.exec(path)?.[1];
        const directory = posix.dirname(context.filename.replaceAll('\\', '/'));
        const check = (source, typeOnly) => {
            if (typeof source?.value !== 'string') {
                return;
            }
            const value = source.value;
            const named = appPackage.exec(value)?.[1];
            if (named) {
                if (!(zone === 'runner' && named === 'server')) {
                    context.report({ messageId: zone, node: source });
                }
                return;
            }
            if (!value.startsWith('.')) {
                return;
            }
            const resolved = posix.resolve(directory, value);
            const [, target, kind] = workspace.exec(resolved) ?? [];
            if (!target || target === home) {
                return;
            }
            if (kind === 'packages') {
                context.report({ messageId: 'packagePath', node: source });
                return;
            }
            const routerType = zone === 'app' && typeOnly && hausRouter.test(resolved);
            const runnerToServer = zone === 'runner' && target === 'apps/server';
            if (!(routerType || runnerToServer)) {
                context.report({ messageId: zone, node: source });
            }
        };
        return importSourceVisitors(check);
    },
};
