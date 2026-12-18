import { computerNoModelCalls } from './computer-no-model-calls.mjs';
import { configEnvLoader } from './config-env-loader.mjs';
import { herouiCompoundChildren } from './heroui-compound-children.mjs';
import { herouiDialogForm } from './heroui-dialog-form.mjs';
import { herouiSpacingOverride } from './heroui-spacing-override.mjs';
import { hugeiconsProOnly } from './hugeicons-pro-only.mjs';
import { loadingMarkOnly } from './loading-mark-only.mjs';
import { runnerBoundary } from './runner-boundary.mjs';
import { strataBridge } from './strata-bridge.mjs';
import { strataControls } from './strata-controls.mjs';
import { strataImports } from './strata-imports.mjs';
import { updateRequiredCode } from './update-required-code.mjs';

export const nativeRules = {
    'strata-imports': strataImports,
    'strata-bridge': strataBridge,
    'strata-controls': strataControls,
};

export default {
    meta: { name: 'haus' },
    rules: {
        'computer-no-model-calls': computerNoModelCalls,
        'config-env-loader': configEnvLoader,
        'heroui-compound-children': herouiCompoundChildren,
        'heroui-dialog-form': herouiDialogForm,
        'heroui-spacing-override': herouiSpacingOverride,
        'hugeicons-pro-only': hugeiconsProOnly,
        'loading-mark-only': loadingMarkOnly,
        'runner-boundary': runnerBoundary,
        'update-required-code': updateRequiredCode,
    },
};
