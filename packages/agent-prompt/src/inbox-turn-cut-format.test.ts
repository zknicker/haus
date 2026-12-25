import { expect, test } from 'bun:test';
import { composeTurnCutInput } from './inbox-turn-cut-format.ts';

test('a cut turn reads as a continuation whose finished calls already ran', () => {
    expect(composeTurnCutInput({ cause: 'update' }, { isColdStart: false })).toBe(
        [
            '[turn cut · Haus updated]',
            'Haus updated while your last turn was running, so that turn ended partway and this one continues it. Nobody stopped it.',
            'A call the cut caught may read as declined or aborted; nobody declined or aborted it, and it may have taken effect fully, partly or not at all. Every other call that shows a result in this conversation already ran, messages included, and Haus does not run it again.',
        ].join('\n')
    );
    expect(composeTurnCutInput({ cause: 'restart' }, { isColdStart: false })).toStartWith(
        '[turn cut · Haus restarted]\nHaus restarted while your last turn was running'
    );
});

test('in a new session, a cut turn says its calls are not there to read', () => {
    const text = composeTurnCutInput({ cause: 'update' }, { isColdStart: true });
    expect(text).toContain('does not hold that turn’s calls');
    expect(text).not.toContain('shows a result in this conversation');
});
