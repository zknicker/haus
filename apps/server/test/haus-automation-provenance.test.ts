import { registerAnswersTheFireContextCases } from './haus-automation-provenance-answers-the-fire-context-cases.ts';
import { registerExplicitCauseOutranksInferenceCases } from './haus-automation-provenance-explicit-cause-outranks-inference-cases.ts';
import { registerFiresTriggerReceiptHandsCases } from './haus-automation-provenance-fires-trigger-receipt-hands-cases.ts';
import { registerSuiteLifecycle } from './haus-automation-provenance.fixture.ts';

registerSuiteLifecycle();
registerFiresTriggerReceiptHandsCases();
registerAnswersTheFireContextCases();
registerExplicitCauseOutranksInferenceCases();
