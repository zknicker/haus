import { expect, test } from 'bun:test';
import {
    agentSkillNames,
    countAgentAutomations,
    formatAllSettingsFact,
    formatAutomationsFact,
    formatNameList,
    isUnsetFact,
} from './captain-facts-model.ts';

test('the Automations fact counts what is still standing, not what has run', () => {
    const counts = countAgentAutomations(
        [{ status: 'scheduled' }, { status: 'fired' }, { status: 'scheduled' }],
        [{ status: 'armed' }, { status: 'disabled' }]
    );
    const none = countAgentAutomations([], []);

    expect(counts).toEqual({ armedTriggers: 1, scheduledReminders: 2, total: 3 });
    expect(formatAutomationsFact(counts)).toBe('2 reminders · 1 trigger');
    expect(formatAutomationsFact({ armedTriggers: 0, scheduledReminders: 1, total: 1 })).toBe(
        '1 reminder'
    );
    expect(formatAutomationsFact(none)).toBe('Nothing scheduled');
    expect(isUnsetFact(formatAutomationsFact(none))).toBe(true);
});

test('All settings counts what stands behind it, dropping zero halves', () => {
    const none = { armedTriggers: 0, scheduledReminders: 0, total: 0 };

    expect(formatAllSettingsFact({ armedTriggers: 1, scheduledReminders: 3, total: 4 }, 5)).toBe(
        '3 reminders · 1 trigger · 5 skills'
    );
    expect(formatAllSettingsFact(none, 1)).toBe('1 skill');
    expect(formatAllSettingsFact(none, 0)).toBe('Nothing scheduled');
});

test('a card names two members, counts the rest, and reads None as unset', () => {
    expect(formatNameList([])).toBe('None');
    expect(formatNameList(['Visuals'])).toBe('Visuals');
    expect(formatNameList(['Atlas', 'BidBeacon', 'Cove', 'Drift'])).toBe('Atlas, BidBeacon +2');
    expect(isUnsetFact(formatNameList([]))).toBe(true);
    expect(isUnsetFact(formatNameList(['Atlas']))).toBe(false);
    expect(isUnsetFact(undefined)).toBe(false);
});

test('Skills are named from the reporting Agent library, and empty without a report', () => {
    const agentSkills = [
        { agentId: 'agt_1', skills: [{ name: 'research' }, { name: 'writing' }] },
        { agentId: 'agt_2', skills: [{ name: 'research' }] },
    ];
    expect(agentSkillNames(agentSkills, 'agt_1')).toEqual(['research', 'writing']);
    expect(agentSkillNames(agentSkills, 'agt_missing')).toEqual([]);
    expect(agentSkillNames(undefined, 'agt_1')).toEqual([]);
});
