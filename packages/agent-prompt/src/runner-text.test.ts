import { expect, test } from 'bun:test';
import { composePdfPage, composeUnknownToolCalls, pdfViewNotes } from './runner-text.ts';

test('the turn after a runner crash names each tool call whose outcome is unknown', () => {
    expect(composeUnknownToolCalls(['toolu_1', 'toolu_2'])).toBe(
        'Haus restarted during your last turn, so these tool calls may or may not have taken effect: toolu_1, toolu_2. Check their effects before running them again.'
    );
    expect(composeUnknownToolCalls([])).toBeNull();
});

test("a PDF's view marks each page, and says when a page has no text", () => {
    expect(composePdfPage(1, 3, 'First page text\n')).toBe('[Page 1 of 3]\nFirst page text');
    expect(composePdfPage(2, 3, ' \n')).toBe('[Page 2 of 3]\n(No text on this page.)');
});

test("a PDF's view names what it cut and left out, and the view_range that shows it", () => {
    expect(pdfViewNotes.continue({ first: 1, last: 12 }, 40, [13, -1])).toBe(
        '[Showing pages 1-12 of 40. Use view_range [13, -1] to continue.]'
    );
    expect(pdfViewNotes.continue({ first: 3, last: 3 }, 40, [4, 9])).toBe(
        '[Showing page 3 of 40. Use view_range [4, 9] to continue.]'
    );
    expect(pdfViewNotes.moreFigures([7, 8, 9, 12, 20, 21])).toBe(
        'Pages 7-9, 12 and 20-21 also have figures or scanned content. view_range [7, 7] shows a page with its image, and a range shows up to 10 pages with their images.'
    );
    expect(pdfViewNotes.moreFigures([4])).toBe(
        'Page 4 also has figures or scanned content. view_range [4, 4] shows a page with its image, and a range shows up to 10 pages with their images.'
    );
    expect(pdfViewNotes.rangeWithoutImages([11, 12])).toBe(
        'Pages 11-12 are shown without images, because a view shows up to 10 page images. Use view_range [11, 12] to see them.'
    );
    expect(pdfViewNotes.rangeWithoutImages([11])).toBe(
        'Page 11 is shown without images, because a view shows up to 10 page images. Use view_range [11, 11] to see them.'
    );
});
