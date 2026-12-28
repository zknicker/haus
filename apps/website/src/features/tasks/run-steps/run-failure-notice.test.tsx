import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { RunFailureAlert } from './run-failure-alert.tsx';
import { describeRunFailure } from './run-failure-notice.ts';

test('a run that needs a model connection says which provider is disconnected and where', () => {
    assert.deepEqual(
        describeRunFailure({
            failure: { detail: null, reason: 'No ChatGPT connection', step: null },
            failureKind: 'authentication',
            machineLabel: "Zach's MacBook Pro",
            modelId: 'gpt-5.6-sol',
        }),
        {
            description: "ChatGPT is disconnected on Zach's MacBook Pro.",
            kind: 'connection',
            title: 'Agent could not reply',
        }
    );
    const unplaced = describeRunFailure({
        failure: null,
        failureKind: 'authentication',
        machineLabel: null,
        modelId: 'claude-opus-5',
    });
    assert.equal(unplaced.description, 'Claude is disconnected.');
});

test('a run on a model Haus dropped says so, with nothing to connect', () => {
    assert.deepEqual(
        describeRunFailure({
            failure: null,
            failureKind: 'authentication',
            machineLabel: "Zach's MacBook Pro",
            modelId: 'grok-4.7',
        }),
        {
            description: 'Haus does not offer grok-4.7.',
            detail: null,
            kind: 'failed',
            showsOutput: false,
            title: 'Agent could not reply',
        }
    );
});

test('a starting repo that did not open names the repo and the reason', () => {
    const reason = 'Could not clone acme/app: the Haus GitHub App needs access. Ask an Admin.';
    assert.deepEqual(
        describeRunFailure({
            failure: {
                detail: `Haus could not open acme/app. ${reason}`,
                reason: 'Haus could not open acme/app',
                step: null,
            },
            failureKind: 'checkout',
            machineLabel: null,
            modelId: 'gpt-5.6-sol',
        }),
        { description: reason, kind: 'checkout', title: 'Haus could not open acme/app' }
    );
});

test('any other failure says what happened and where it stopped', () => {
    assert.deepEqual(
        describeRunFailure({
            failure: {
                detail: null,
                reason: 'Timed out',
                step: { key: 'call-test', label: 'bun test' },
            },
            failureKind: 'timeout',
            machineLabel: null,
            modelId: 'gpt-5.6-sol',
        }),
        {
            description: 'Stopped at bun test.',
            detail: null,
            kind: 'failed',
            showsOutput: true,
            title: 'Timed out',
        }
    );
    const bare = describeRunFailure({
        failure: null,
        failureKind: null,
        machineLabel: null,
        modelId: null,
    });
    assert.equal(bare.title, 'The run failed');
    assert.equal(bare.description, null);
    assert.equal(bare.kind === 'failed' && bare.showsOutput, false);
});

test('the failure Alert is the neutral stock Alert with an icon and a one-word action', () => {
    const markup = renderToStaticMarkup(
        <RunFailureAlert
            notice={{
                description: 'Stopped at bun test.',
                detail: null,
                kind: 'failed',
                showsOutput: true,
                title: 'Timed out',
            }}
            onShowOutput={() => undefined}
        />
    );
    assert.match(markup, /class="alert alert--default[^"]*"/);
    assert.match(markup, /alert__indicator/);
    assert.doesNotMatch(markup, /danger/);
    assert.match(markup, /alert__title[^>]*>Timed out</);
    assert.match(markup, /<button[^>]*button--ghost[^>]*>Show<\/button>/);
});
