import { genericModuleNames } from './generic-module-names.mjs';
import { testRule } from './rule-tester.mjs';

const code = 'export const x = 1;';

testRule('generic-module-names', genericModuleNames, {
    valid: [
        { code, filename: 'apps/website/src/features/chats/chat-transcript-rows.ts' },
        { code, filename: 'apps/computer/src/repos/git-credential-helper.ts' },
        { code, filename: 'apps/computer/src/drive/drive-folder.test-utils.ts' },
        { code, filename: 'apps/website/src/lib/select-all.ts' },
        { code, filename: 'apps/website/src/features/shared-artifact-chip.tsx' },
        { code, filename: 'packages/haus-api/src/claim-shared.ts' },
        { code, filename: 'apps/server/src/utils/time.test.ts' },
    ],
    invalid: [
        {
            code,
            filename: 'apps/website/src/lib/utils.ts',
            errors: [{ messageId: 'bucket', data: { path: 'apps/website/src/lib/utils.ts' } }],
        },
        {
            code,
            filename: 'apps/website/src/features/chats/chat-transcript-item-utils.ts',
            errors: [
                {
                    messageId: 'bucket',
                    data: { path: 'apps/website/src/features/chats/chat-transcript-item-utils.ts' },
                },
            ],
        },
        {
            code,
            filename: 'apps/server/src/utils/time.ts',
            errors: [{ messageId: 'bucket', data: { path: 'apps/server/src/utils/time.ts' } }],
        },
        {
            code,
            filename: 'packages/haus-api/src/common/ids.ts',
            errors: [
                { messageId: 'bucket', data: { path: 'packages/haus-api/src/common/ids.ts' } },
            ],
        },
        {
            code,
            filename: 'apps/runner/src/turn/helpers.ts',
            errors: [{ messageId: 'bucket', data: { path: 'apps/runner/src/turn/helpers.ts' } }],
        },
        {
            code,
            filename: 'apps/runner/src/turn/shared.ts',
            errors: [{ messageId: 'bucket', data: { path: 'apps/runner/src/turn/shared.ts' } }],
        },
    ],
});
