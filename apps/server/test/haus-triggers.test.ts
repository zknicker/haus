import { registerAnswersReplayHistorySpendingCases } from './haus-triggers-answers-replay-history-spending-cases.ts';
import { registerMintsOneReadableSecretCases } from './haus-triggers-mints-one-readable-secret-cases.ts';
import { registerSuiteLifecycle } from './haus-triggers.fixture.ts';

registerSuiteLifecycle();
registerMintsOneReadableSecretCases();
registerAnswersReplayHistorySpendingCases();
