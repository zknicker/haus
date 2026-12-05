import { expect, test } from 'bun:test';
import { renderAgentInstructions } from './managed-instructions.ts';
import {
    composePdfPage,
    composePdfTimedOut,
    composePdfTooLarge,
    composePdfTooManyPages,
    composePdfUnreadable,
    composeUnknownToolCalls,
    pdfViewNotes,
    runnerMachineFacts,
    runnerRuntimeVersions,
    runnerToolDescriptions,
    runnerUnsentWrite,
    taskRunnerToolDescriptions,
    webSearchNotConfigured,
} from './runner-text.ts';

test('the turn after a runner crash names each tool call whose outcome is unknown', () => {
    expect(composeUnknownToolCalls(['toolu_1', 'toolu_2'])).toBe(
        'Haus restarted during your last turn, so these tool calls may or may not have taken effect: toolu_1, toolu_2. Check their effects before running them again.'
    );
    expect(composeUnknownToolCalls([])).toBeNull();
});

test('a runner render names the Machine fallback, never a host the runner cannot know', () => {
    const prompt = renderAgentInstructions({
        machine: runnerMachineFacts.machine,
        workspacePath: runnerMachineFacts.workspacePath,
        runtimeVersion: runnerRuntimeVersions['claude-agent-sdk'],
        agentId: 'agt_blippy',
        agentName: 'Blippy',
        homeTimezone: 'UTC',
        initialRole: null,
    });

    expect(prompt).toContain(
        [
            '- Agent: @Blippy (agt_blippy)',
            '- Machine: your default Computer (run `haus computer list` for names and status)',
            '- Runtime: Haus runner, Claude Agent SDK',
            '- Workspace: your working directory on your Machine, where every bash call starts',
            '- Home timezone: UTC',
        ].join('\n')
    );
    expect(prompt).not.toContain('not known to Haus');
    expect(runnerRuntimeVersions['pi-durable']).toBe('Haus runner, Pi Durable');
});

test('Captain machine tools reach another Computer through computer, and Task tools stay on one Machine', () => {
    const machineTools = [
        'apply_patch',
        'bash',
        'process_kill',
        'process_read',
        'shell',
        'str_replace_based_edit_tool',
        'view_image',
    ] as const;
    for (const name of machineTools) {
        expect(runnerToolDescriptions[name]).toContain('the one `computer` names');
        expect(taskRunnerToolDescriptions[name]).toContain('your Machine');
        expect(taskRunnerToolDescriptions[name]).not.toContain('`computer`');
    }
    expect(Object.keys(taskRunnerToolDescriptions).sort()).toEqual(
        Object.keys(runnerToolDescriptions).sort()
    );
    expect(runnerToolDescriptions.bash).toContain('works while that Computer is offline');
    expect(taskRunnerToolDescriptions.bash).toContain('works while your Machine is offline');
    expect(runnerToolDescriptions.process_read).toContain('when it ends, a process exit wakes you');
    expect(runnerToolDescriptions.process_kill).toContain(
        'Ending it yourself sends no exit notice.'
    );
    expect(runnerToolDescriptions.web_fetch).toContain(
        'It runs in Haus, not on your Machine, so it cannot reach private or local addresses.'
    );
    expect(taskRunnerToolDescriptions.web_fetch).toBe(runnerToolDescriptions.web_fetch);
    expect(taskRunnerToolDescriptions.execute).toBe(runnerToolDescriptions.execute);
    expect(runnerToolDescriptions.execute).toContain('tools.call({ name, args })');
});

test('a write whose bytes never reached the Server says nothing was written', () => {
    expect(runnerUnsentWrite.failed('The Server refused the payload upload (HTTP 413).')).toBe(
        'The bytes could not reach the Server, so nothing was written. The Server refused the payload upload (HTTP 413).'
    );
    expect(runnerUnsentWrite.cancelled).toBe('Nothing was written.');
});

test("a PDF's view marks each page, and says when a page has no text", () => {
    expect(composePdfPage(1, 3, 'First page text\n')).toBe('[Page 1 of 3]\nFirst page text');
    expect(composePdfPage(2, 3, ' \n')).toBe('[Page 2 of 3]\n(No text on this page.)');
    expect(composePdfTooLarge('26.0MB')).toBe('PDF is 26.0MB; the limit is 25 MiB.');
    expect(composePdfTooManyPages(2001, 2000)).toBe('PDF has 2001 pages; the limit is 2000.');
    expect(composePdfTimedOut(60)).toBe(
        'Reading this PDF took longer than 60 seconds, so view stopped.'
    );
    expect(composePdfUnreadable('Invalid PDF structure.')).toBe(
        'Could not read the text of this PDF. Invalid PDF structure.'
    );
});

test("a PDF's view names what it cut and left out, and the view_range that shows it", () => {
    expect(pdfViewNotes.continue({ first: 1, last: 12 }, 40, [13, -1])).toBe(
        '[Showing pages 1-12 of 40. Use view_range [13, -1] to continue.]'
    );
    expect(pdfViewNotes.continue({ first: 3, last: 3 }, 40, [4, 9])).toBe(
        '[Showing page 3 of 40. Use view_range [4, 9] to continue.]'
    );
    expect(pdfViewNotes.cut(3, '50.0KB')).toBe('[Page 3 is over the 50.0KB limit, so it was cut.]');
    expect(pdfViewNotes.moreFigures([7, 8, 9, 12, 20, 21])).toBe(
        'Pages 7-9, 12 and 20-21 also have figures or scanned content. view_range [7, 7] shows a page with its image, and a range shows up to 10 pages with their images.'
    );
    expect(pdfViewNotes.moreFigures([4])).toBe(
        'Page 4 also has figures or scanned content. view_range [4, 4] shows a page with its image, and a range shows up to 10 pages with their images.'
    );
    expect(pdfViewNotes.rangeWithoutImages([11, 12])).toBe(
        'Pages 11-12 are shown without images, because a view shows up to 10 page images. Use view_range [11, 12] to see them.'
    );
    expect(pdfViewNotes.rangeWithoutImages([11])).toBe(
        'Page 11 is shown without images, because a view shows up to 10 page images. Use view_range [11, 11] to see them.'
    );
    expect(pdfViewNotes.imageFailed(2, 'Canvas could not load.')).toBe(
        'Page 2 could not be shown as an image. Canvas could not load.'
    );
    expect(pdfViewNotes.invalidRange([5, 9], 3)).toBe(
        'Invalid view_range [5, 9]: on a PDF it selects pages, from 1 to 3, and an end of -1 runs to the last page.'
    );
});

test('a Pi Agent without search hears that it is not configured and where to go instead', () => {
    expect(webSearchNotConfigured).toBe(
        'Web search is not configured for this Haus. Use `web_fetch` to read a URL you already know.'
    );
});
