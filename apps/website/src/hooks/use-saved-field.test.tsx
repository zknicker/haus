import { expect, test } from 'bun:test';
import * as React from 'react';
import { installRealtimeTestDom } from '../test-support/realtime-stream-harness.tsx';
import { createCallHarness } from '../test-support/trpc-call-harness.tsx';
import { useSavedField } from './use-saved-field.ts';

installRealtimeTestDom();

test('leaving a field saves what was typed', async () => {
    const page = await openField('unmounts');
    await page.type('Lost');
    await page.leave();
    expect(page.sent).toEqual(['unmounts: Lost']);
    await page.close();
});

test('a tab that hides the field saves what was typed', async () => {
    const page = await openField('hides');
    await page.type('Hidden');
    await page.hide();
    expect(page.sent).toEqual(['hides: Hidden']);
    await page.close();
});

test('moving to another record saves the text on the record it was typed for', async () => {
    const page = await openField('first');
    await page.type('For the first');
    await page.moveTo('second');
    expect(page.sent).toEqual(['first: For the first']);
    expect(page.value()).toBe('Old');
    await page.close();
});

test('leaving an untouched field saves nothing', async () => {
    const page = await openField('untouched', { suggested: 'suggestion' });
    await page.leave();
    expect(page.sent).toEqual([]);
    await page.close();
});

test('an invalid value is not saved on leaving, and is there with its reason on return', async () => {
    const page = await openField('invalid', {
        invalid: (text) => (text.includes(' ') ? 'No spaces.' : null),
    });
    await page.type('two words');
    await page.leave();
    expect(page.sent).toEqual([]);

    await page.comeBack();
    expect(page.value()).toBe('two words');
    expect(page.error()).toBe('No spaces.');
    await page.close();
});

test('Escape puts the saved value back, and leaving the field then saves nothing', async () => {
    const page = await openField('escape');
    await page.type('Not this');
    expect(await page.escape()).toBe('kept to the field');
    expect(page.value()).toBe('Old');
    await page.blur();
    await page.leave();
    expect(page.sent).toEqual([]);
    await page.close();
});

test('Escape on an unchanged field is left for the dialog around it', async () => {
    const page = await openField('escape-unchanged');
    expect(await page.escape()).toBe('passed on');
    await page.close();
});

test('a save refused after leaving keeps the text and the reason for the return', async () => {
    const page = await openField('refused');
    await page.type('Taken');
    await page.leave();
    await page.refuse('That name is taken.');
    await page.comeBack();
    expect(page.value()).toBe('Taken');
    expect(page.error()).toBe('That name is taken.');

    await page.leave();
    expect(page.sent).toEqual(['refused: Taken']);

    await page.comeBack();
    await page.type('Free');
    expect(page.error()).toBeNull();
    await page.close();
});

test('leaving refused text as it is sends nothing, and Enter sends it again', async () => {
    const page = await openField('refused-in-place');
    await page.type('Taken');
    await page.blur();
    await page.refuse('That name is taken.');
    await page.blur();
    expect(page.sent).toEqual(['refused-in-place: Taken']);
    expect(page.error()).toBe('That name is taken.');

    await page.enter();
    expect(page.sent).toEqual(['refused-in-place: Taken', 'refused-in-place: Taken']);
    await page.close();
});

test('a suggestion is saved by Enter, not by passing through or after Escape', async () => {
    const page = await openField('suggested', { saved: '', suggested: 'alice' });
    await page.blur();
    await page.type('bob');
    await page.escape();
    expect(page.value()).toBe('alice');
    await page.blur();
    expect(page.sent).toEqual([]);

    await page.enter();
    expect(page.sent).toEqual(['suggested: alice']);
    await page.close();
});

test('Escape clears a refused suggestion', async () => {
    const page = await openField('suggested-refused', { saved: '', suggested: 'alice' });
    await page.enter();
    await page.refuse('That handle is taken.');
    expect(page.error()).toBe('That handle is taken.');

    expect(await page.escape()).toBe('kept to the field');
    expect(page.error()).toBeNull();
    expect(await page.escape()).toBe('passed on');
    await page.close();
});

test('leaving while the save is on its way does not send it twice', async () => {
    const page = await openField('in-flight');
    await page.type('Once');
    await page.blur();
    await page.leave();
    expect(page.sent).toEqual(['in-flight: Once']);
    await page.close();
});

type Options = Pick<Parameters<typeof useSavedField>[0], 'invalid' | 'suggested'> & {
    saved?: string;
};

async function openField(firstRecord: string, options: Options = {}) {
    const sent: string[] = [];
    const saves: ReturnType<typeof Promise.withResolvers<void>>[] = [];
    const shown: { field?: ReturnType<typeof useSavedField> } = {};
    const page: { show?: (next: Partial<Place>) => void } = {};

    function Field({ record }: { record: string }) {
        shown.field = useSavedField({
            saved: 'Old',
            ...options,
            draftKey: record,
            save: (value) => {
                const save = Promise.withResolvers<void>();
                sent.push(`${record}: ${value}`);
                saves.push(save);
                return save.promise;
            },
        });
        return null;
    }

    function Page() {
        const [place, setPlace] = React.useState<Place>({ mode: 'visible', record: firstRecord });
        page.show = (next) => setPlace((current) => ({ ...current, ...next }));
        return (
            <React.Activity mode={place.mode}>
                {place.record ? <Field record={place.record} /> : null}
            </React.Activity>
        );
    }

    const harness = createCallHarness();
    const mounted = await harness.mount(<Page />);
    const field = () => {
        if (!shown.field) {
            throw new Error('The field did not mount.');
        }
        return shown.field;
    };
    const show = (next: Partial<Place>) => harness.act(async () => page.show?.(next));
    const press = async (key: string) => {
        const heard = { by: 'passed on' };
        await harness.act(async () =>
            field().input.onKeyDown({
                currentTarget: { blur: () => field().field.onBlur() },
                key,
                nativeEvent: { isComposing: false },
                stopPropagation: () => {
                    heard.by = 'kept to the field';
                },
            } as React.KeyboardEvent<HTMLInputElement>)
        );
        return heard.by;
    };

    return {
        blur: () => harness.act(async () => field().field.onBlur()),
        close: mounted.unmount,
        comeBack: () => show({ record: firstRecord }),
        enter: () => press('Enter'),
        error: () => field().error,
        escape: () => press('Escape'),
        hide: () => show({ mode: 'hidden' }),
        leave: () => show({ record: null }),
        moveTo: (record: string) => show({ record }),
        refuse: (reason: string) =>
            harness.act(async () => saves.at(-1)?.reject(new Error(reason))),
        sent,
        type: (text: string) => harness.act(async () => field().field.onChange(text)),
        value: () => field().value,
    };
}

interface Place {
    mode: 'hidden' | 'visible';
    record: null | string;
}
