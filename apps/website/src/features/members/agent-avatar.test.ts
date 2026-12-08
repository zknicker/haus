import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { availabilityLabel } from '../computers/presentation.ts';
import { AgentAvatar } from './agent-avatar.tsx';

test('an erroring Agent reads as Paused once its wakes are paused', () => {
    expect(availabilityLabel({ availability: 'error' })).toBe('Needs attention');
    expect(
        availabilityLabel({
            availability: 'error',
            wakePause: {
                failureCount: 3,
                lastFailure: { at: '2026-10-06T11:00:00.000Z', code: null, kind: 'unknown' },
                nextProbeAt: null,
                pausedAt: '2026-10-06T11:00:00.000Z',
            },
        })
    ).toBe('Paused');
});

test('AgentAvatar wears its availability as a badge colour, offline on the muted fill', () => {
    const avatar = (availability: 'idle' | 'offline') =>
        renderToStaticMarkup(
            AgentAvatar({
                agent: { availability, avatarUrl: null, displayName: 'Blippy', id: 'agt_blippy' },
                size: 24,
            })
        );
    const idle = avatar('idle');
    const offline = avatar('offline');

    expect(idle).toContain('data-agent-status="idle"');
    expect(idle).toContain('badge--success');
    expect(idle).not.toContain('badge--warning');
    expect(offline).toContain('data-agent-status="offline"');
    expect(offline).toContain('badge--default');
    expect(offline).toContain('bg-muted');
});
