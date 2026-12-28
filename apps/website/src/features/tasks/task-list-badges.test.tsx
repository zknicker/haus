import { expect, test } from 'bun:test';
import { ChatGptIcon } from '@hugeicons-pro/core-stroke-rounded';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from '../../components/ui/icon.tsx';
import { TaskModelBadge } from './task-list-badges.tsx';

const chatgptPath = / d="([^"]+)"/u.exec(renderToStaticMarkup(<Icon icon={ChatGptIcon} />))?.[1];

test('a past Grok or OpenRouter Task keeps its model name and never wears the ChatGPT mark', () => {
    expect(chatgptPath).toBeString();
    expect(renderToStaticMarkup(<TaskModelBadge label="Sol" model="gpt-6.1-sol" />)).toContain(
        chatgptPath ?? ''
    );
    for (const model of ['grok-4.7', 'z-ai/glm-5.3']) {
        const html = renderToStaticMarkup(<TaskModelBadge label={model} model={model} />);
        expect(html).toContain(`>${model}<`);
        expect(html).toContain('<svg');
        expect(html).not.toContain(chatgptPath ?? '');
    }
});
