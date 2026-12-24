import { expect, test } from 'bun:test';
import { needsTaskName } from './task-name.ts';
import { cleanTitle } from './task-title-writer.ts';
import { autoTaskTitle } from './task-title.ts';

test('a title loses the quotes, breaks and full stop a model adds', () => {
    expect(cleanTitle('"Count merged pull requests."\n')).toBe('Count merged pull requests');
});

test('an empty or overlong answer names nothing', () => {
    expect(cleanTitle('  ')).toBeNull();
    expect(cleanTitle('word '.repeat(40))).toBeNull();
});

test('only a long request still under its cut title needs a name', () => {
    const prompt = 'Please add a script that counts the merged pull requests in each release';
    const title = autoTaskTitle(prompt);
    expect(needsTaskName({ title, titleCustom: false }, prompt)).toBe(true);
    expect(needsTaskName({ title, titleCustom: true }, prompt)).toBe(false);
    expect(needsTaskName({ title: 'Count merges', titleCustom: false }, prompt)).toBe(false);
    expect(needsTaskName({ title: 'Fix the footer', titleCustom: false }, 'Fix the footer')).toBe(
        false
    );
});
