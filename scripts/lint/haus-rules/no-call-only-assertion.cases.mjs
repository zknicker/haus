import { noCallOnlyAssertion } from './no-call-only-assertion.mjs';
import { testRule } from './rule-tester.mjs';

const callOnly = (matcher) => ({ data: { matcher }, messageId: 'callOnly' });

testRule('no-call-only-assertion', noCallOnlyAssertion, {
    valid: [
        "test('a', () => { expect(send).toHaveBeenCalledWith({ id: 'a' }); });",
        "test('a', () => { expect(send).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledWith('a'); });",
        "test('a', () => { expect(send).toHaveBeenLastCalledWith('b'); expect(send).toHaveBeenCalled(); });",
        "test('a', () => { expect(send).toHaveBeenNthCalledWith(2, 'b'); expect(send).toBeCalledTimes(2); });",
        "test('a', () => { expect(send.mock.calls).toEqual([['a']]); expect(send).toHaveBeenCalledTimes(1); });",
        "test('a', () => { expect(send).not.toHaveBeenCalled(); expect(send.mock.lastCall).toEqual(undefined); });",
        "test('a', () => { expect(result).toEqual({ sent: true }); });",
    ],
    invalid: [
        {
            code: "test('a', () => { expect(send).toHaveBeenCalled(); });",
            errors: [callOnly('toHaveBeenCalled')],
        },
        {
            code: "test('a', () => { expect(send).not.toHaveBeenCalled(); });",
            errors: [callOnly('not.toHaveBeenCalled')],
        },
        {
            code: "test('a', () => { expect(send).toHaveBeenCalledTimes(2); });",
            errors: [callOnly('toHaveBeenCalledTimes')],
        },
        {
            code: "it('a', () => { expect(send).toBeCalled(); expect(notify).toHaveBeenCalledWith('x'); });",
            errors: [callOnly('toBeCalled')],
        },
        {
            code: [
                "test('a', () => { expect(send).toHaveBeenCalledWith('a'); });",
                "test('b', () => { expect(send).toHaveBeenCalledTimes(1); });",
            ].join('\n'),
            errors: [callOnly('toHaveBeenCalledTimes')],
        },
        {
            code: "test.each([1, 2])('a %d', () => { expect(log.info).toHaveBeenCalledTimes(0); });",
            errors: [callOnly('toHaveBeenCalledTimes')],
        },
        {
            code: 'function expectQuiet(spy) { expect(spy).not.toHaveBeenCalled(); }',
            errors: [callOnly('not.toHaveBeenCalled')],
        },
    ],
});
