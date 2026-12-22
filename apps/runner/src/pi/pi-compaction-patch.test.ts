import { afterEach, expect, test } from 'bun:test';
import type { SimpleStreamOptions, TranscriptContext } from '@earendil-works/pi-ai';
import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import { drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { agentDir, collect, fauxHarness, launch } from './pi-faux-run.ts';

afterEach(drainCleanups);

test('Pi merges the earlier summary to a size target, with no output cap and medium thinking', async () => {
    const { run } = await startedRun();
    const requests: { options: SimpleStreamOptions | undefined; text: string }[] = [];
    const respond = (context: TranscriptContext, options: SimpleStreamOptions | undefined) => {
        const text = JSON.stringify(context.messages);
        const isSummary = text.includes('context summarization assistant');
        if (isSummary) {
            requests.push({ options, text });
        }
        return fauxAssistantMessage([
            fauxText(isSummary ? `Summary ${requests.length}.` : 'Noted.'),
        ]);
    };
    const harness = fauxHarness(Array.from({ length: 24 }, () => respond));
    const driver = harness.factory({
        ...launch(await agentDir(), run.tools),
        reasoningEffort: 'high',
    });
    const session = await driver.openSession({ resumeFrom: undefined, sessionId: 'agt_1-1' });
    const long = 'word '.repeat(90_000);
    for (const prompt of [long, 'Go on.', long, 'Go on.', long, 'Go on.']) {
        const turn = await session.startTurn({ prompt, signal: live() });
        await collect(turn.events);
        await turn.settle();
    }
    await session.destroy();

    const merged = requests.find((request) => request.text.includes('Summary 1.'));
    expect(merged?.text).toContain('merge duplicates, collapse finished work');
    expect(merged?.text).toContain('under about 6,000 words');
    expect(merged?.text).not.toContain('preserve its information');
    expect(requests.map(({ options }) => [options?.reasoning, options?.maxTokens])).toEqual(
        requests.map(() => ['medium', undefined])
    );
});
