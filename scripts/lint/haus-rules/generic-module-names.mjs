import { isTestPath, repoPath } from './rule-scope.mjs';

const bucket = '(?:common|helpers|misc|shared|util|utils)';
const bucketFolder = new RegExp(`(?:^|/)${bucket}/`, 'u');
const bucketFile = new RegExp(
    `(?:^|/)${bucket}\\.[^/]*$|-(?:helpers|misc|util|utils)\\.[^/]*$`,
    'u'
);

export const genericModuleNames = {
    meta: {
        type: 'problem',
        messages: {
            bucket: '`{{path}}` is a grab-bag name (utils, helpers, common, shared, misc), so every unrelated function lands in it. Name the module for the product noun or capability it serves, such as `chat-transcript-rows.ts`, and put it beside its callers.',
        },
    },
    create(context) {
        const path = repoPath(context);
        if (isTestPath(path) || !(bucketFolder.test(path) || bucketFile.test(path))) {
            return {};
        }
        return {
            Program(node) {
                context.report({ data: { path }, messageId: 'bucket', node });
            },
        };
    },
};
