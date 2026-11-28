import { expect, test } from 'bun:test';
import { remindersSection, triggersSection } from './automation-instructions.ts';

const fireToTask = 'that message is the origin of a Task';

test('a fire answers top-level with --cause', () => {
    expect(remindersSection).toContain(
        'Answer it with a new top-level message in the anchor chat carrying `--cause <fireId>`'
    );
    expect(triggersSection).toContain(
        'answer it with a new top-level message in the anchor chat carrying `--cause <fireId>`'
    );
});

test('fire sections leave Task creation to the crew section', () => {
    expect(remindersSection).not.toContain(fireToTask);
    expect(triggersSection).not.toContain(fireToTask);
});

test("a reminder anchored to a Task belongs to and wakes that Task's agent, not the Captain", () => {
    expect(remindersSection).toContain(
        "A one-time reminder anchored to a Task (`--target task:<shortId>`) belongs to and wakes that Task's agent, not you."
    );
    expect(remindersSection).not.toContain('wakes you there');
});
