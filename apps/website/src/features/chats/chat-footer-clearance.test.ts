import { expect, test } from 'bun:test';
import { chatFooterClearance } from './chat-footer-clearance.ts';

test('the clearance covers the footer, extends to a stack rising above it, and rounds up', () => {
    expect(chatFooterClearance({ footerBottom: 800, footerTop: 720 })).toBe(80);
    expect(chatFooterClearance({ footerBottom: 800, footerTop: 720, stackTop: 668 })).toBe(132);
    expect(chatFooterClearance({ footerBottom: 800, footerTop: 720, stackTop: 740 })).toBe(80);
    expect(chatFooterClearance({ footerBottom: 800.2, footerTop: 720 })).toBe(81);
    expect(chatFooterClearance({ footerBottom: 0, footerTop: 0 })).toBe(0);
});
