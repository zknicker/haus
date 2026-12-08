import { expect, test } from 'bun:test';
import type { Trigger } from '@haus/api';
import {
    canCreateTrigger,
    canSaveTriggerEdit,
    canTestTrigger,
    formatTriggerActivity,
    formatTriggerFireDetail,
    formatTriggerFireTime,
    formatTriggerHistoryTime,
    refusalText,
    resolveTriggerSheetMode,
    triggerCreatorName,
    triggerEditPatch,
    triggerInstructionIssue,
    triggerRowStatus,
    triggerTitleIssue,
} from './agent-trigger-model.ts';

const now = new Date('2026-09-02T12:00:00.000Z').getTime();

test('a row carries a status only when disabled or when an armed GitHub Trigger has a problem', () => {
    expect(triggerRowStatus({ kind: 'webhook', status: 'armed' })).toBeNull();
    expect(triggerRowStatus({ kind: 'webhook', status: 'disabled' })).toBe('Disabled');
    expect(
        triggerRowStatus({ github: { problem: null }, kind: 'github', status: 'armed' })
    ).toBeNull();
    expect(
        triggerRowStatus({
            github: { problem: 'sign_in_required' },
            kind: 'github',
            status: 'armed',
        })
    ).toBe('Sign in required');
    expect(
        triggerRowStatus({
            github: { problem: 'installation_removed' },
            kind: 'github',
            status: 'disabled',
        })
    ).toBe('Disabled');
    expect(canTestTrigger({ status: 'armed' })).toBe(true);
    expect(canTestTrigger({ status: 'disabled' })).toBe(false);
});

test('activity pairs the relative last fire with its count, or says it never fired', () => {
    expect(formatTriggerActivity({ fireCount: 0, lastFiredAt: null }, now)).toBe('Never fired');
    expect(formatTriggerActivity({ fireCount: 3, lastFiredAt: null }, now)).toBe('Never fired');
    expect(
        formatTriggerActivity({ fireCount: 12, lastFiredAt: '2026-09-02T09:00:00.000Z' }, now)
    ).toBe('Last fired 3h ago · 12 fires');
    expect(
        formatTriggerActivity({ fireCount: 1, lastFiredAt: '2026-09-01T12:00:00.000Z' }, now)
    ).toBe('Last fired 1d ago · 1 fire');
});

test('a fire states its sender facts and time in the viewer’s saved zone', () => {
    expect(
        formatTriggerFireDetail({
            contentType: 'application/json',
            dedupeKey: null,
            payloadBytes: 42,
        })
    ).toBe('42 bytes · application/json');
    expect(
        formatTriggerFireDetail({ contentType: null, dedupeKey: 'build-19', payloadBytes: 2048 })
    ).toBe('2 KB · key build-19');
    expect(formatTriggerHistoryTime('2026-09-02T11:00:00.000Z', 'UTC')).toBe(
        'Sep 2, 2026 at 11:00 AM'
    );
    expect(formatTriggerFireTime({ receivedAt: '2026-09-02T23:30:00.000Z' }, 'Asia/Kolkata')).toBe(
        'Sep 3, 2026 at 5:00 AM'
    );
    expect(formatTriggerHistoryTime('2026-09-02T23:30:00.000Z', 'America/Los_Angeles')).toBe(
        'Sep 2, 2026 at 4:30 PM'
    );
    expect(triggerCreatorName({ createdByHandle: 'zach' }, 'Blippy')).toBe('@zach');
    expect(triggerCreatorName({ createdByHandle: null }, 'Blippy')).toBe('Blippy');
});

test('Create waits for a bounded name and a kind, and the instruction stays optional', () => {
    expect(canCreateTrigger({ instruction: '', kind: null, title: 'Deploy finished' })).toBe(false);
    expect(canCreateTrigger({ instruction: '', kind: 'webhook', title: '   ' })).toBe(false);
    expect(canCreateTrigger({ instruction: '', kind: 'webhook', title: 'Deploy finished' })).toBe(
        true
    );
    expect(canCreateTrigger({ instruction: '', kind: 'webhook', title: 'a'.repeat(201) })).toBe(
        false
    );
    expect(triggerTitleIssue('ok')).toBeNull();
    expect(triggerTitleIssue('a'.repeat(201))).toBe('Keep the name under 200 characters.');
    expect(triggerInstructionIssue('ok')).toBeNull();
    expect(triggerInstructionIssue('é'.repeat(2049))).toBe(
        'Keep the instruction under 4096 bytes.'
    );
});

test('an edit sends only what changed, clears the instruction to null, and needs a name', () => {
    const saved = { instruction: 'Summarise the build.', title: 'Deploy finished' };

    expect(triggerEditPatch(saved, saved)).toBeNull();
    expect(canSaveTriggerEdit(saved, saved)).toBe(false);
    expect(triggerEditPatch({ ...saved, title: 'Deploy done' }, saved)).toEqual({
        title: 'Deploy done',
    });
    expect(canSaveTriggerEdit({ ...saved, title: 'Deploy done' }, saved)).toBe(true);
    expect(triggerEditPatch({ ...saved, instruction: '   ' }, saved)).toEqual({
        instruction: null,
    });
    expect(triggerEditPatch({ ...saved, instruction: '' }, { ...saved, instruction: null })).toBe(
        null
    );
    expect(canSaveTriggerEdit({ ...saved, title: '  ' }, saved)).toBe(false);
});

test('a refusal reads without its leading code', () => {
    expect(refusalText('github_access_required: Grant the Agent access.')).toBe(
        'Grant the Agent access.'
    );
    expect(refusalText('Something broke.')).toBe('Something broke.');
});

test('the drawer resolves create, or a detail against the rows still listed', () => {
    const row = {
        anchorChatId: 'chat_1',
        anchorMessageId: null,
        createdAt: '2026-09-01T12:00:00.000Z',
        createdByHandle: 'zach',
        createdByUserId: 'user_1',
        disabledAt: null,
        fireCount: 0,
        id: 'trg_1',
        instruction: 'Summarise the build.',
        kind: 'webhook',
        lastFiredAt: null,
        ownerAgentId: 'agent_1',
        ownerHandle: 'blippy',
        status: 'armed',
        title: 'Deploy finished',
        updatedAt: '2026-09-01T12:00:00.000Z',
        url: 'https://example.test/t/trg_1',
        version: 1,
    } satisfies Trigger;
    const detail = { kind: 'detail', triggerId: 'trg_1' } as const;

    expect(resolveTriggerSheetMode(null, [row])).toBeNull();
    expect(resolveTriggerSheetMode({ kind: 'create' }, [])).toEqual({ kind: 'create' });
    expect(resolveTriggerSheetMode(detail, [row])).toEqual({ kind: 'detail', trigger: row });
    expect(resolveTriggerSheetMode(detail, [])).toBeNull();
});
