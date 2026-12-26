import { appLayers } from './app-layers.mjs';
import { computerNoModelCalls } from './computer-no-model-calls.mjs';
import { configEnvLoader } from './config-env-loader.mjs';
import { herouiCompoundChildren } from './heroui-compound-children.mjs';
import { herouiDialogForm } from './heroui-dialog-form.mjs';
import { herouiItemKey } from './heroui-item-key.mjs';
import { herouiOverlayState } from './heroui-overlay-state.mjs';
import { herouiSpacingOverride } from './heroui-spacing-override.mjs';
import { hugeiconsProOnly } from './hugeicons-pro-only.mjs';
import { loadingMarkOnly } from './loading-mark-only.mjs';
import { noLiteralTextSize } from './no-literal-text-size.mjs';
import { processBoundary } from './process-boundary.mjs';
import { queryBroadRefetch } from './query-broad-refetch.mjs';
import { queryPolicy } from './query-policy.mjs';
import { queryPolling } from './query-polling.mjs';
import { queryResultSpread } from './query-result-spread.mjs';
import { runnerBoundary } from './runner-boundary.mjs';
import { timerFetch } from './timer-fetch.mjs';
import { updateRequiredCode } from './update-required-code.mjs';

export default {
    meta: { name: 'haus' },
    rules: {
        'app-layers': appLayers,
        'computer-no-model-calls': computerNoModelCalls,
        'config-env-loader': configEnvLoader,
        'heroui-compound-children': herouiCompoundChildren,
        'heroui-dialog-form': herouiDialogForm,
        'heroui-item-key': herouiItemKey,
        'heroui-overlay-state': herouiOverlayState,
        'heroui-spacing-override': herouiSpacingOverride,
        'hugeicons-pro-only': hugeiconsProOnly,
        'loading-mark-only': loadingMarkOnly,
        'no-literal-text-size': noLiteralTextSize,
        'process-boundary': processBoundary,
        'query-broad-refetch': queryBroadRefetch,
        'query-policy': queryPolicy,
        'query-polling': queryPolling,
        'query-result-spread': queryResultSpread,
        'runner-boundary': runnerBoundary,
        'timer-fetch': timerFetch,
        'update-required-code': updateRequiredCode,
    },
};
