import { expect, test } from 'bun:test';
import { utimes } from 'node:fs/promises';
import { createComputerExecutionJournal, executionJournalPath } from './execution-journal.ts';
import { liveJournal, uploadHarness } from './journal-uploader.test-support.ts';

test('a run the Server stores while a backfill pass is listing is not resent into silence', async () => {
    const h = await uploadHarness();
    h.offline();
    const live = await liveJournal(h, 'agt_race', 'run_race');
    await live.recordToolCall({ toolCallId: 'one', toolName: 'bash' });
    await live.finish('completed');
    const older = new Date(Date.now() - 60_000);
    await utimes(executionJournalPath(h.agentRoot('agt_race'), 'run_race'), older, older);
    const onDisk = await createComputerExecutionJournal({
        agentRoot: h.agentRoot('agt_disk'),
        runId: 'run_disk',
    });
    await onDisk.finish('completed');

    h.online();
    await h.until(() => h.sent.some((frame) => frame.runId === 'run_disk'));
    const held = h.sent.splice(0);
    h.acknowledge(held.filter((frame) => frame.runId === 'run_disk'));
    h.acknowledge(held.filter((frame) => frame.runId === 'run_race'));
    await h.uploader.drained();

    expect(held.map((frame) => frame.runId)).toEqual([
        'run_race',
        'run_race',
        'run_race',
        'run_disk',
    ]);
    expect(h.sent).toEqual([]);
    expect(await h.unsynced()).toEqual([]);
});
