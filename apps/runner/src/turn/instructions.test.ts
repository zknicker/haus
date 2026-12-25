import { expect, test } from 'bun:test';
import { memoryWarningCharacters, planRulesDelivery } from '@haus/agent-prompt';
import { skillEntry } from './agent-drive.ts';
import { crossesMemoryWarning, planMemoryDelivery, sessionAfterTurn } from './instructions.ts';
import { turnText } from './runtime-driver.ts';
import { freshSession } from './session-file.ts';
import { standingContext } from './standing-context.ts';

const resumed = {
    ...freshSession({ generation: 2, harness: 'claude-agent-sdk', modelId: 'claude-sonnet-5' }),
    deliveredMemoryDigest: null,
    nativeSessionId: 'native-1',
};

test('a resumed turn carries a changed MEMORY.md ahead of its input and never the instructions', () => {
    const memory = planMemoryDelivery({
        content: '# Memory\n- ship R3\n',
        isResume: true,
        receipt: null,
    });
    expect(
        turnText({
            context: standingContext({
                current: { hasEveryRule: true, memory: '# Memory\n- ship R3\n', rules: [] },
                isResume: true,
                memory,
                rules: planRulesDelivery({ files: [], isResume: true, receipts: {} }),
            }),
            prompt: 'Start.',
        })
    ).toBe(
        [
            '<haus-memory>',
            'Your MEMORY.md, as it is now. Haus puts it here whenever it changed since this session last saw it.',
            '',
            '# Memory',
            '- ship R3',
            '</haus-memory>',
            '',
            'Start.',
        ].join('\n')
    );
});

test('a completed turn advances the memory receipt, an interrupted or compacted one does not', () => {
    const memory = planMemoryDelivery({ content: 'notes', isResume: true, receipt: null });
    const after = (outcome: 'completed' | 'interrupted', compacted: boolean) =>
        sessionAfterTurn({
            memory,
            nativeSessionId: 'native-1',
            outcome,
            rules: planRulesDelivery({ files: [], isResume: true, receipts: {} }),
            session: resumed,
            turn: { bootstrapFingerprint: 'boot', compacted },
        });
    expect(after('completed', false)).toMatchObject({
        deliveredMemoryDigest: memory.digest,
        interruptedTurn: false,
    });
    expect(after('interrupted', false)).toMatchObject({
        deliveredMemoryDigest: null,
        interruptedTurn: true,
    });
    expect(after('completed', true)).toMatchObject({ deliveredMemoryDigest: null });
});

test('an unchanged MEMORY.md adds nothing to a resumed turn', () => {
    const first = planMemoryDelivery({ content: 'notes', isResume: false, receipt: null });
    const again = planMemoryDelivery({ content: 'notes', isResume: true, receipt: first.digest });
    expect(again.block).toBeNull();
});

test('a skill listing entry reads the SKILL.md frontmatter, falling back to its folder', () => {
    expect(
        skillEntry(
            'visuals',
            '---\nname: visuals\ndescription: "Make charts and diagrams."\n---\n# Visuals'
        )
    ).toEqual({ description: 'Make charts and diagrams.', name: 'visuals' });
    expect(skillEntry('notes', '# No frontmatter')).toEqual({ description: '', name: 'notes' });
});

test('MEMORY.md crosses the warning once: from under it, or from no earlier read, to over it', () => {
    const read = (characters: number) =>
        planMemoryDelivery({ content: 'x'.repeat(characters), isResume: true, receipt: null });
    const after = (characters: number | null) => ({ ...resumed, memoryCharacters: characters });

    expect(crossesMemoryWarning(read(memoryWarningCharacters + 1), after(11_000))).toBe(true);
    expect(crossesMemoryWarning(read(memoryWarningCharacters + 1), after(12_500))).toBe(false);
    expect(crossesMemoryWarning(read(memoryWarningCharacters), after(11_000))).toBe(false);
    expect(crossesMemoryWarning(read(memoryWarningCharacters + 1), after(null))).toBe(true);
    expect(
        sessionAfterTurn({
            memory: read(9000),
            nativeSessionId: 'native-1',
            outcome: 'failed',
            rules: planRulesDelivery({ files: [], isResume: true, receipts: {} }),
            session: resumed,
            turn: { bootstrapFingerprint: 'boot', compacted: false },
        }).memoryCharacters
    ).toBe(9000);
});
