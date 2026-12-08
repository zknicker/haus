import { afterEach, describe, expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { getTextSize, selectTextSize } from '../../../hooks/shell/use-text-size.ts';
import { readStoredTextSize, stampTextSize, textSizeStorageKey } from '../../../lib/text-size.ts';
import { applyTextSize, TextSizeField, TextSizeRow } from './text-size-row.tsx';

describe('text size setting', () => {
    afterEach(() => {
        selectTextSize('default', null);
    });

    test('shows the live size, Default until picked', () => {
        expect(shownValue(renderToStaticMarkup(<TextSizeRow />))).toBe('Default');
        expect(shownValue(renderToStaticMarkup(<TextSizeField size="larger" />))).toBe('Larger');
        selectTextSize('small', null);
        expect(shownValue(renderToStaticMarkup(<TextSizeRow />))).toBe('Small');
    });

    test('a pick applies the size, and anything else is ignored', () => {
        applyTextSize('large');
        expect(getTextSize()).toBe('large');
        applyTextSize('huge');
        expect(getTextSize()).toBe('large');
    });

    test('the stored size reads back, and missing or unknown values read as Default', () => {
        const stored = new Map<string, string>();
        const storage = {
            getItem: (key: string) => stored.get(key) ?? null,
            setItem: (key: string, value: string) => {
                stored.set(key, value);
            },
        };
        expect(readStoredTextSize(storage)).toBe('default');
        selectTextSize('larger', storage);
        expect(stored.get(textSizeStorageKey)).toBe('larger');
        expect(readStoredTextSize(storage)).toBe('larger');
        stored.set(textSizeStorageKey, 'gigantic');
        expect(readStoredTextSize(storage)).toBe('default');
        expect(readStoredTextSize(null)).toBe('default');
    });

    test('the root carries the size, and Default carries none', () => {
        const root = { dataset: {} as DOMStringMap } as HTMLElement;
        stampTextSize(root, 'large');
        expect(root.dataset.textSize).toBe('large');
        stampTextSize(root, 'default');
        expect(root.dataset.textSize).toBeUndefined();
    });
});

function shownValue(markup: string) {
    return markup.match(/data-slot="select-value"[^>]*><span[^>]*>([^<]+)</)?.[1];
}
