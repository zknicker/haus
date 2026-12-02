import { expect, test } from 'bun:test';
import { renderMemoryTidyPrompt } from './memory-tidy-prompt.ts';

const prompt = renderMemoryTidyPrompt({ handle: 'Piper' });

test('the tidy pass works on its own memory in its Drive folder, with history in Drive', () => {
    expect(prompt).toContain('only job is tidying your own memory');
    expect(prompt).toContain('posts nothing to chat');
    expect(prompt).toContain('`drive/agents/Piper/`');
    expect(prompt).toContain('`haus drive versions <path>`');
});

test('it runs the consolidate phases: take stock, consolidate, tidy the index', () => {
    expect(prompt.indexOf('## Take stock')).toBeLessThan(prompt.indexOf('## Consolidate'));
    expect(prompt.indexOf('## Consolidate')).toBeLessThan(prompt.indexOf('## Tidy the index'));
    expect(prompt).toContain('Separate the durable from the dated.');
    expect(prompt).toContain('Merge notes on the same subject into one');
    expect(prompt).toContain('Turn relative dates');
    expect(prompt).toContain('Drop what you can look up again');
    expect(prompt).toContain('belongs in `AGENTS.md` beside `MEMORY.md`');
    expect(prompt).toContain('`WORKER.md`');
});

test('it keeps every fact, writes plain sentences, stays under the warning, and ends with a summary line', () => {
    expect(prompt).toContain('Every fact you hold now survives the pass');
    expect(prompt).toContain('Write plain sentences with ordinary spacing');
    expect(prompt).toContain('warns past 12,000');
    expect(prompt).toContain('cuts it at 16,000 characters');
    expect(prompt).toContain('End with one line saying what changed');
});
