import { expect, test } from 'bun:test';
import { curatedModels } from '../model-catalog.ts';
import { codexModel } from './codex-catalog.ts';

const offered = curatedModels.flatMap(({ id, modelIds }) => (id === 'codex' ? modelIds : []));

test.each(offered)('%s is never told to script its tools, which it calls directly', async (id) => {
    const { catalog } = await codexModel(id, {});

    expect(catalog).toContain('"tool_mode":"direct"');
    expect(catalog.match(/functions\.exec|ALL_TOOLS|Promise\./gu)).toBeNull();
});
