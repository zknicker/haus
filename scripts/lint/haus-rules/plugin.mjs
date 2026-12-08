import { computerNoModelCalls } from './computer-no-model-calls.mjs';
import { configEnvLoader } from './config-env-loader.mjs';
import { herouiCompoundChildren } from './heroui-compound-children.mjs';
import { herouiDialogForm } from './heroui-dialog-form.mjs';
import { herouiSpacingOverride } from './heroui-spacing-override.mjs';
import { hugeiconsProOnly } from './hugeicons-pro-only.mjs';
import { noCallOnlyAssertion } from './no-call-only-assertion.mjs';
import { noLooseAssertion } from './no-loose-assertion.mjs';
import { noSourceTextTest } from './no-source-text-test.mjs';
import { noTestSleep } from './no-test-sleep.mjs';
import { runnerBoundary } from './runner-boundary.mjs';
import { updateRequiredCode } from './update-required-code.mjs';

/** The repo's own Oxlint rules, registered as `haus/<rule>` in oxlint.config.mts. */
export default {
    meta: { name: 'haus' },
    rules: {
        'computer-no-model-calls': computerNoModelCalls,
        'config-env-loader': configEnvLoader,
        'heroui-compound-children': herouiCompoundChildren,
        'heroui-dialog-form': herouiDialogForm,
        'heroui-spacing-override': herouiSpacingOverride,
        'hugeicons-pro-only': hugeiconsProOnly,
        'no-call-only-assertion': noCallOnlyAssertion,
        'no-loose-assertion': noLooseAssertion,
        'no-source-text-test': noSourceTextTest,
        'no-test-sleep': noTestSleep,
        'runner-boundary': runnerBoundary,
        'update-required-code': updateRequiredCode,
    },
};
