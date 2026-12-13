import { expect, test } from 'bun:test';
import {
    journalChangeIntervalMs,
    publishExecutionJournalChange,
    subscribeToExecutionJournalChanges,
} from './execution-journal-changes.ts';

test('a burst of journal changes yields one leading and one trailing notice per run', async () => {
    let now = 0;
    const scheduled: { at: number; run: () => void }[] = [];
    const clock = {
        now: () => now,
        schedule: (run: () => void, ms: number) => scheduled.push({ at: now + ms, run }),
    };
    const advance = async (to: number) => {
        await settle();
        now = to;
        for (const task of scheduled.splice(0).sort((a, b) => a.at - b.at)) {
            if (task.at <= now) {
                task.run();
            } else {
                scheduled.push(task);
            }
        }
        await settle();
    };
    const heard: string[] = [];
    const controller = new AbortController();
    const listening = (async () => {
        for await (const change of subscribeToExecutionJournalChanges(controller.signal)) {
            heard.push(`${change.runId}@${now}`);
        }
    })().catch((cause: unknown) => {
        expect(cause).toHaveProperty('name', 'AbortError');
    });
    await settle();

    const change = (runId: string) => ({ agentId: 'agt_1', runId, serverId: 'srv_throttle' });
    publishExecutionJournalChange(change('run_a'), clock);
    publishExecutionJournalChange(change('run_a'), clock);
    publishExecutionJournalChange(change('run_b'), clock);
    await advance(300);
    publishExecutionJournalChange(change('run_a'), clock);
    await advance(journalChangeIntervalMs);
    await advance(journalChangeIntervalMs * 3);
    publishExecutionJournalChange(change('run_a'), clock);
    await settle();
    controller.abort();
    await listening;

    expect(heard).toEqual(['run_a@0', 'run_b@0', 'run_a@1000', 'run_a@3000']);
});

function settle() {
    return new Promise((resolve) => setImmediate(resolve));
}
