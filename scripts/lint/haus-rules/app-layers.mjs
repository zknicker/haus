import { isTestFile, sourcePath, visitImports } from './import-sources.mjs';

const lowerLayer = /(?:^|\/)apps\/website\/src\/(components|lib)\//u;
const upperLayer = /(?:^|\/)apps\/website\/src\/(features|routes)\//u;

export const appLayers = {
    meta: {
        type: 'problem',
        messages: {
            upwardImport:
                '`{{lower}}` is shared by every feature, so it cannot import `{{upper}}`. Move the shared part down, or pass it in from the feature.',
        },
    },
    create(context) {
        const filename = sourcePath(context);
        const lower = lowerLayer.exec(filename)?.[1];
        if (!lower || isTestFile(filename)) {
            return {};
        }
        return visitImports(filename, ({ node, path }) => {
            const upper = upperLayer.exec(path)?.[1];
            if (upper) {
                context.report({ data: { lower, upper }, messageId: 'upwardImport', node });
            }
        });
    },
};
