import { expect, test } from 'bun:test';
import type { MessageCause } from '@haus/api';
import type * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { TrpcTestProvider } from '../../../test-support/trpc-test-provider.tsx';
import { keycapHour } from './automation-keycap.tsx';
import { MessageCauseAvatarBadge, MessageCauseHoverContent } from './message-cause-line.tsx';

test('the cause badge sits on the avatar: the key alone, named for screen readers', () => {
    const trigger = render(badge(triggerCause()));
    const reminder = render(badge(reminderCause()));

    expect(trigger).toContain('data-testid="avatar"');
    expect(trigger).toContain('aria-label="Open Trigger: Deploy finished"');
    expect(reminder).toContain('Reminder: Weekly self-review');
    expect(trigger + reminder).not.toContain('>Deploy finished<');
    expect(reminder).not.toContain('Every Monday at 09:00');
    expect(trigger + reminder).not.toContain('text-warning');
    expect(trigger + reminder).not.toContain('text-danger');
});

test('a Trigger keycap prints a bolt; a Reminder keycap is a calendar page with its hour', () => {
    const trigger = render(badge(triggerCause()));
    const reminder = render(badge(reminderCause()));

    expect(trigger).toContain('data-automation-keycap="trigger"');
    expect(trigger).toContain('text-automation-keycap-ink-trigger');
    expect(trigger).not.toContain('bg-reminder-mark');
    expect(reminder).toContain('data-automation-keycap="reminder"');
    expect(reminder).toContain('bg-reminder-mark');
    expect(reminder).toContain(`>${keycapHour(reminderCause().firedAt)}</span>`);
    expect(reminder).toMatch(/height:18px;width:18px/);
    expect(reminder).toContain('data-message-cause=""');
});

test('keycapHour prints the hour on a 12-hour clock, and nothing for a bad stamp', () => {
    const nineOFour = new Date(2026, 9, 23, 9, 4).toISOString();
    const afternoon = new Date(2026, 9, 23, 15, 30).toISOString();

    expect(keycapHour(nineOFour)).toBe('9');
    expect(keycapHour(afternoon)).toBe('3');
    expect(keycapHour('not a time')).toBe('');
    expect(keycapHour('2026-10-23T13:04:00.000Z', 'America/New_York')).toBe('9');
});

test('the hover card carries the same key as the line', () => {
    const hover = render(<MessageCauseHoverContent cause={triggerCause()} />);

    expect(hover).toContain('data-automation-keycap="trigger"');
    expect(hover).toMatch(/height:16px;width:16px/);
});

test('the cause badge opens the owning Agent’s Automations tab', () => {
    const markup = render(badge(reminderCause()));

    expect(markup).toContain('aria-label="Open Reminder: Weekly self-review"');
    expect(markup).toContain('href="/s/dev/agents/agt_blippy/automations"');
});

test('the hover card previews the automation without management links', () => {
    const markup = render(<MessageCauseHoverContent cause={triggerCause()} />);

    expect(markup).toContain('Deploy finished');
    expect(markup).toContain('· Webhook');
    expect(markup).toContain('Armed · Last fired 4m ago · 12 fires');
    expect(markup).toContain('Summarize the deploy in this DM; flag failures.');
    expect(markup).toContain('haus-hover-card__identity');
    expect(markup).not.toContain('<a');
    expect(markup).not.toContain('Manage in Automations');
});

test('a hover card says when Haus inferred the link rather than the Agent naming it', () => {
    const inferred = render(
        <MessageCauseHoverContent cause={{ ...triggerCause(), attribution: 'inferred' }} />
    );

    expect(inferred).toContain('Attributed by Haus');
    expect(render(<MessageCauseHoverContent cause={triggerCause()} />)).not.toContain(
        'Attributed by Haus'
    );
});

test('a Reminder hover card trades the fire count for its cadence', () => {
    const markup = render(<MessageCauseHoverContent cause={reminderCause()} />);

    expect(markup).toContain('>Every Monday at 09:00</p>');
    expect(markup).not.toContain('· Every Monday at 09:00');
    expect(markup).toContain('Scheduled');
    expect(markup).not.toContain('fires');
});

test('an archived automation keeps its badge but loses the way into Automations', () => {
    const archived = render(badge(archivedReminderCause()));

    expect(archived).toContain('Weekly self-review');
    expect(archived).toContain('data-automation-keycap="reminder"');
    expect(archived).not.toContain('<a');
    expect(archived).not.toContain('/automations');
});

test('an archived hover card states the snapshot and says the record is gone', () => {
    const markup = render(<MessageCauseHoverContent cause={archivedTriggerCause()} />);

    expect(markup).toContain('Deploy finished');
    expect(markup).toContain('Webhook');
    expect(markup).toContain('Archived · Fired 4m ago');
    expect(markup).not.toContain('Armed');
    expect(markup).not.toContain('Last fired');
    expect(markup).not.toContain('fires');
    expect(markup).not.toContain('Summarize the deploy in this DM; flag failures.');
});

function render(element: React.ReactElement) {
    return renderToStaticMarkup(
        <TrpcTestProvider>
            <MemoryRouter initialEntries={['/s/dev/c/cht_dm']}>
                <Routes>
                    <Route element={element} path="/s/:slug/*" />
                </Routes>
            </MemoryRouter>
        </TrpcTestProvider>
    );
}

function triggerCause() {
    return {
        attribution: 'explicit',
        automationId: 'trg_deploy',
        description: null,
        firedAt: relativeMinutesAgo(4),
        fireId: 'trf_12',
        kind: 'trigger',
        live: {
            fireCount: 12,
            instruction: 'Summarize the deploy in this DM; flag failures.',
            lastFiredAt: relativeMinutesAgo(4),
            status: 'armed',
        },
        ownerAgentId: 'agt_blippy',
        summary: 'Webhook',
        title: 'Deploy finished',
    } satisfies MessageCause;
}

function reminderCause() {
    return {
        attribution: 'explicit',
        automationId: 'rem_review',
        description: null,
        firedAt: '2026-08-27T13:00:00.000Z',
        fireId: 'rmf_6',
        kind: 'reminder',
        live: {
            fireCount: 6,
            instruction: null,
            lastFiredAt: '2026-08-27T13:00:00.000Z',
            status: 'scheduled',
        },
        ownerAgentId: 'agt_blippy',
        summary: 'Every Monday at 09:00',
        title: 'Weekly self-review',
    } satisfies MessageCause;
}

function relativeMinutesAgo(minutes: number) {
    return new Date(Date.now() - minutes * 60_000).toISOString();
}

function archivedTriggerCause() {
    return { ...triggerCause(), live: null } satisfies MessageCause;
}

function archivedReminderCause() {
    return { ...reminderCause(), live: null } satisfies MessageCause;
}

function badge(cause: MessageCause) {
    return (
        <MessageCauseAvatarBadge cause={cause}>
            <span data-testid="avatar" />
        </MessageCauseAvatarBadge>
    );
}

test('only an explicit insight has a lightbulb and a private preview', () => {
    const cause = { ...triggerCause(), fireId: 'trf_insight_example' };
    expect(render(badge(cause))).toContain('data-automation-keycap="insight"');
    const preview = render(<MessageCauseHoverContent cause={cause} />);
    expect(preview).toContain('Background insight');
    expect(preview).not.toContain(cause.title);
    expect(render(badge({ ...cause, attribution: 'inferred' }))).toContain(
        'data-automation-keycap="trigger"'
    );
    expect(render(badge({ ...triggerCause(), title: 'Background insight' }))).toContain(
        'data-automation-keycap="trigger"'
    );
});
