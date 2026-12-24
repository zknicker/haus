import { isTestFile, sourcePath, visitImports } from './import-sources.mjs';

const appPath = /(?:^|\/)apps\/([^/]+)\/(src|electron)?(?:\/|$)?/u;
const appPackage = /^@haus\/(computer|runner|server|website)(?:\/|$)/u;
const serverApiTypes = /(?:^|\/)apps\/server\/src\/haus-api\/router\.ts$/u;

export const processBoundary = {
    meta: {
        type: 'problem',
        messages: {
            electronWeb:
                'Electron and the web App are separate programs, and a packaged App ships neither inside the other. Cross through the desktop bridge.',
            otherApp:
                "Apps are separate programs. Share code through a package; the App may import only types, from the Server's haus-api/router.ts.",
        },
    },
    create(context) {
        const filename = sourcePath(context);
        const importer = appPath.exec(filename);
        if (!importer?.[2] || isTestFile(filename)) {
            return {};
        }
        const [, app, area] = importer;
        return visitImports(filename, ({ node, path, typeOnly }) => {
            const target = appPath.exec(path);
            const targetApp = target?.[1] ?? appPackage.exec(path)?.[1];
            if (!targetApp) {
                return;
            }
            if (targetApp !== app) {
                const isApiType = app === 'website' && typeOnly && serverApiTypes.test(path);
                if (!isApiType) {
                    context.report({ messageId: 'otherApp', node });
                }
            } else if (app === 'website' && target?.[2] && target[2] !== area) {
                context.report({ messageId: 'electronWeb', node });
            }
        });
    },
};
