import assert from 'node:assert/strict';
import test from 'node:test';
import { canSubmitComposer, readComposerSendAction } from './composer-send-action.ts';

const stop = { isStopping: false, onStop: () => undefined };

test('an empty composer over live work offers Stop where Send sits', () => {
    assert.equal(readComposerSendAction({ hasPayload: false, stop }), 'stop');
});

test('a draft over live work still sends, to steer it', () => {
    assert.equal(readComposerSendAction({ hasPayload: true, stop }), 'send');
});

test('with no live work the composer always sends', () => {
    assert.equal(readComposerSendAction({ hasPayload: false, stop: null }), 'send');
    assert.equal(readComposerSendAction({ hasPayload: true, stop: null }), 'send');
});

test('a Stop in flight holds every send, even once a draft is typed', () => {
    const stopping = { isStopping: true, onStop: () => undefined };
    assert.equal(readComposerSendAction({ hasPayload: true, stop: stopping }), 'stopping');
    assert.equal(canSubmitComposer({ hasPayload: true, stop: stopping }), false);
    assert.equal(canSubmitComposer({ hasPayload: true, stop }), true);
    assert.equal(canSubmitComposer({ hasPayload: false, stop: null }), false);
});
