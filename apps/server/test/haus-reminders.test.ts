import { describe } from 'bun:test';
import { registerAllowsExactlyOneConcurrentCases } from './haus-reminders-allows-exactly-one-concurrent-cases.ts';
import { registerFiresOnceAtomicallyAdvancesCases } from './haus-reminders-fires-once-atomically-advances-cases.ts';
import { registerSchedulesAuthorOwnedReminderCases } from './haus-reminders-schedules-author-owned-reminder-cases.ts';
import { registerUpdatesSnoozesReminderOptimisticCases } from './haus-reminders-updates-snoozes-reminder-optimistic-cases.ts';
import { registerSuiteLifecycle } from './haus-reminders.fixture.ts';

registerSuiteLifecycle();
describe('reminders', () => {
    registerSchedulesAuthorOwnedReminderCases();
    registerFiresOnceAtomicallyAdvancesCases();
    registerUpdatesSnoozesReminderOptimisticCases();
    registerAllowsExactlyOneConcurrentCases();
});
