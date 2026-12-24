import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TaskRowTitle } from './task-row-title.tsx';

const render = (title: string) => renderToStaticMarkup(<TaskRowTitle title={title} />);

test('a leading emoji is set apart and the rest of the title is unchanged', () => {
    for (const emoji of ['📅', '✂️', '👩‍💻', '👍🏽', '🇬🇧']) {
        expect(render(`${emoji} Count days`)).toBe(
            `<span class="task-row-emoji">${emoji}</span> Count days`
        );
    }
});

test('a title without a leading emoji of its own renders as written', () => {
    for (const title of ['Count days', '3 fixes', 'Ship 📦 today', '📦', '📦Check stock']) {
        expect(render(title)).toBe(title);
    }
});
