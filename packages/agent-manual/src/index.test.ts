import { expect, test } from 'bun:test';
import { getManualTopic, type ManualRecipeTopic, manualTopics } from './index.ts';

const recipes = manualTopics.filter(
    (topic): topic is ManualRecipeTopic => topic.kind === 'recipe'
);
const topicIds = new Set(manualTopics.map((topic) => topic.id));

test('every related id and recipe reference names a published topic', () => {
    const dangling = manualTopics.flatMap((topic) =>
        topic.related.filter((id) => !topicIds.has(id)).map((id) => `${topic.id} → ${id}`)
    );
    const references = recipes.flatMap((topic) =>
        [
            ...topic.body.matchAll(
                /\b(?:archetype|decision|pattern|playbook|technique)\/[a-z0-9-]+/gu
            ),
        ]
            .map(([reference]) => `recipes/${reference}`)
            .filter((id) => !topicIds.has(id))
            .map((id) => `${topic.id} → ${id}`)
    );
    expect([...dangling, ...references]).toEqual([]);
});

test('every recipe is verified and has a trigger', () => {
    expect(
        recipes
            .filter((topic) => topic.evidence !== 'verified' || topic.triggers.length === 0)
            .map((topic) => topic.id)
    ).toEqual([]);
});

test('the recipe index lists every recipe, and the seeded index only the seeded tier', () => {
    const index = getManualTopic('recipes/index')?.body ?? '';
    const seeded = getManualTopic('recipes/seeded')?.body ?? '';

    expect(recipes.filter((topic) => !index.includes(topic.id)).map(({ id }) => id)).toEqual([]);
    expect(
        recipes
            .filter((topic) => seeded.includes(topic.id) !== (topic.tier === 'seeded'))
            .map(({ id }) => id)
    ).toEqual([]);
});

test('an unknown topic id resolves to null', () => {
    expect(getManualTopic('recipes/no-such-topic')).toBeNull();
    expect(getManualTopic('boards')).toBeNull();
    expect(getManualTopic('thread')).toBeNull();
});

test('no Manual text carries a banned term', () => {
    const banned = [
        /\b(raft|slock)\b/iu,
        /login-with-raft|save-as-a-skill/iu,
        /integration login/iu,
        /haus (thread|board|task move|task create)\b/u,
        /\b(in|into|to) the (task|claim)'?s? thread\b|— the (task|claim) thread\b/iu,
    ];
    const offenders = manualTopics.flatMap((topic) =>
        banned
            .filter((pattern) => pattern.test(JSON.stringify(topic)))
            .map((pattern) => `${topic.id}: ${pattern}`)
    );
    expect(offenders).toEqual([]);
});
