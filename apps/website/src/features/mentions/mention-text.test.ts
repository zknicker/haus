import { describe, expect, it } from 'bun:test';
import {
    getActiveMentionQuery,
    normalizeMentions,
    reconcileMentions,
    selectMention,
} from './mention-text.ts';

describe('editing mention text', () => {
    it('finds the active @ query before the caret', () => {
        expect(getActiveMentionQuery('use @Hat', 8)).toEqual({
            end: 8,
            query: 'Hat',
            start: 4,
            trigger: '@',
        });
    });

    it('finds the active $ query as a skills-only trigger', () => {
        expect(getActiveMentionQuery('use $wik', 8)).toEqual({
            end: 8,
            query: 'wik',
            start: 4,
            trigger: '$',
        });
    });

    it('finds the active # query as a channels-only trigger', () => {
        expect(getActiveMentionQuery('go to #prod', 11)).toEqual({
            end: 11,
            query: 'prod',
            start: 6,
            trigger: '#',
        });
    });

    it('never treats a markdown heading as a # query', () => {
        expect(getActiveMentionQuery('# ', 2)).toBeNull();
    });

    it('never treats leading or mid-message slashes as a trigger', () => {
        expect(getActiveMentionQuery('/mod', 4)).toBeNull();
        expect(getActiveMentionQuery('see /mod', 8)).toBeNull();
        expect(getActiveMentionQuery('/usr/local', 10)).toBeNull();
    });

    it('keeps mention offsets aligned when text changes before the mention', () => {
        const mentions = [
            {
                end: 13,
                id: 'hatch-pet',
                kind: 'skill' as const,
                label: 'Hatch Pet',
                projection: 'skill-activation' as const,
                start: 4,
                text: 'Hatch Pet',
            },
        ];

        expect(reconcileMentions('use Hatch Pet', 'please use Hatch Pet', mentions)).toEqual([
            {
                ...mentions[0],
                end: 20,
                start: 11,
            },
        ]);
    });

    it('drops mentions when their text no longer matches', () => {
        expect(
            normalizeMentions('use Hatch', [
                {
                    end: 13,
                    id: 'hatch-pet',
                    kind: 'skill',
                    label: 'Hatch Pet',
                    projection: 'skill-activation',
                    start: 4,
                    text: 'Hatch Pet',
                },
            ])
        ).toEqual([]);
    });

    it('keeps later mention offsets aligned when selecting a new earlier mention', () => {
        expect(
            selectMention({
                activeQuery: {
                    end: 8,
                    query: 'Git',
                    start: 4,
                    trigger: '@',
                },
                content: 'use @Ins then Hatch Pet',
                mentions: [
                    {
                        end: 23,
                        id: 'hatch-pet',
                        kind: 'skill',
                        label: 'Hatch Pet',
                        projection: 'skill-activation',
                        start: 14,
                        text: 'Hatch Pet',
                    },
                ],
                option: {
                    id: 'skill://skill-installer',
                    insertText: 'Skill Installer',
                    kind: 'skill',
                    label: 'Skill Installer',
                    projection: 'skill-activation',
                },
            }).nextMentions
        ).toEqual([
            {
                end: 19,
                id: 'skill://skill-installer',
                kind: 'skill',
                label: 'Skill Installer',
                projection: 'skill-activation',
                start: 4,
                text: 'Skill Installer',
            },
            {
                end: 34,
                id: 'hatch-pet',
                kind: 'skill',
                label: 'Hatch Pet',
                projection: 'skill-activation',
                start: 25,
                text: 'Hatch Pet',
            },
        ]);
    });

    it('adds a trailing space after selecting a mention at the end of the prompt', () => {
        expect(
            selectMention({
                activeQuery: {
                    end: 11,
                    query: 'Hat',
                    start: 7,
                    trigger: '@',
                },
                content: 'launch @Hat',
                mentions: [],
                option: {
                    id: 'skill://hatch-pet',
                    insertText: 'Hatch Pet',
                    kind: 'skill',
                    label: 'Hatch Pet',
                    projection: 'skill-activation',
                },
            })
        ).toMatchObject({
            nextCaretIndex: 17,
            nextContent: 'launch Hatch Pet ',
            nextMentions: [
                {
                    end: 16,
                    id: 'skill://hatch-pet',
                    kind: 'skill',
                    label: 'Hatch Pet',
                    projection: 'skill-activation',
                    start: 7,
                    text: 'Hatch Pet',
                },
            ],
        });
    });
});
