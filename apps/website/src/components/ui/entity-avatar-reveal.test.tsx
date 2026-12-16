import { afterAll, expect, test } from 'bun:test';
import * as React from 'react';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { createRenderCensus } from '../../test-support/render-census.tsx';

const restoreDom = installFakeDom();
const scope = globalThis as Record<string, unknown>;
const savedImage = scope.Image;
afterAll(() => {
    scope.Image = savedImage;
    restoreDom();
});
scope.Image = class {
    complete = true;
    crossOrigin: string | null = null;
    naturalWidth = 32;
    src = '';
    addEventListener() {}
    removeEventListener() {}
};

const { AvatarBackgrounds, EntityAvatar } = await import('./entity-avatar.tsx');
const { createRoot } = await import('react-dom/client');
const { act } = React;

if (await imagesLoadHere()) {
    test('hiding and revealing a loaded avatar renders none of it', async () => {
        const { census, CensusRoot, observe } = createRenderCensus();
        const container = document.createElement('div');
        observe(container);
        const root = createRoot(container);
        const show = (mode: 'hidden' | 'visible') =>
            act(() =>
                root.render(
                    <CensusRoot>
                        <React.Activity mode={mode}>
                            <EntityAvatar name="Blippy" src="/avatars/blippy.png" />
                        </React.Activity>
                    </CensusRoot>
                )
            );
        await show('visible');
        expect(census.renders()).toContain('HeroUI.Avatar.Image');

        census.reset();
        await show('hidden');
        await show('visible');

        expect(census.renders().filter((name) => name !== 'CensusRoot')).toEqual([]);
        await act(() => root.unmount());
    });

    test('only the matching image follows changes to the agent color', async () => {
        const container = document.createElement('div');
        const root = createRoot(container);
        const show = (color: string) =>
            act(() =>
                root.render(
                    <AvatarBackgrounds value={{ '/agent.png': color }}>
                        <EntityAvatar name="Blippy" src="/agent.png" />
                        <EntityAvatar name="Ada" src="/human.png" />
                    </AvatarBackgrounds>
                )
            );
        await show('red');
        const images = Array.from(
            container.childNodes,
            (node) => node.firstChild as HTMLImageElement
        );
        expect(images[0]?.style.backgroundColor).toBe('red');
        await show('blue');
        expect(images[0]?.style.backgroundColor).toBe('blue');
        expect(images[1]?.style.backgroundColor).toBeFalsy();
        await act(() => root.unmount());
    });

    test('an avatar whose image goes away shows its initials', async () => {
        const container = document.createElement('div');
        const root = createRoot(container);
        await act(() => root.render(<EntityAvatar name="Blippy" src="/avatars/blippy.png" />));
        expect(container.textContent).toBe('');

        await act(() => root.render(<EntityAvatar name="Blippy" src={null} />));
        expect(container.textContent).toBe('BL');
        await act(() => root.unmount());
    });
} else {
    test('avatar reveal tests pass in a fresh process', () => {
        const run = Bun.spawnSync([process.execPath, 'test', import.meta.path], {
            env: { ...process.env, HAUS_AVATAR_REVEAL_ISOLATED: '1' },
        });
        expect(run.stderr.toString()).toContain(' 3 pass');
        expect(run.exitCode).toBe(0);
    });
}

async function imagesLoadHere() {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(() => root.render(<EntityAvatar name="Blippy" src="/avatars/probe.png" />));
    const loaded = container.textContent === '';
    await act(() => root.unmount());
    if (!loaded && process.env.HAUS_AVATAR_REVEAL_ISOLATED === '1') {
        throw new Error('avatar images never load, even in a fresh process');
    }
    return loaded;
}
