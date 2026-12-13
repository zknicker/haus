import { describe } from 'bun:test';
import { registerRecoversOneOverdueFireCases } from './haus-reminder-scheduler-recovers-one-overdue-fire-cases.ts';
import { registerReplaysOneOfflineScriptCases } from './haus-reminder-scheduler-replays-one-offline-script-cases.ts';
import { registerSuiteLifecycle } from './haus-reminder-scheduler.fixture.ts';

registerSuiteLifecycle();
describe('reminder scheduler lifecycle', () => {
    registerRecoversOneOverdueFireCases();
    registerReplaysOneOfflineScriptCases();
});
