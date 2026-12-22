import { beforeEach, expect, test } from 'bun:test';
import { TRPCClientError } from '@trpc/client';
import { forgetFieldDrafts, hasFieldDrafts } from '../../../hooks/field-drafts.ts';
import { useSkillFile } from '../../../hooks/members/use-skill-file.ts';
import { useSkillSave } from '../../../hooks/members/use-skill-save.ts';
import { flushed } from '../../../test-support/flushed.ts';
import { installRealtimeTestDom } from '../../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../../test-support/trpc-call-harness.tsx';
import { useSkillDraft } from './use-skill-draft.ts';

installRealtimeTestDom();
beforeEach(forgetFieldDrafts);

const conflict = 'This skill changed since you opened it.';

test('text typed over a changed skill survives the conflict, and the next Save lands', async () => {
    const computer = skillOnComputer();
    const dialog = await openSkill(computer);
    await dialog.type('Mine');
    computer.edit('Theirs');
    expect(await dialog.save()).toBe(conflict);
    expect(dialog.shows()).toBe('Mine');

    await dialog.type('Mine, longer');
    expect(await dialog.save()).toBe('saved');
    expect(computer.content()).toBe('Mine, longer');
    expect(dialog.shows()).toBe('Mine, longer');
    expect(hasFieldDrafts()).toBe(false);
    await dialog.leave();
});

test('text left behind is there on return, and still cannot replace a version not seen', async () => {
    const computer = skillOnComputer();
    const dialog = await openSkill(computer);
    await dialog.type('Mine');
    await dialog.leave();
    computer.edit('Theirs');

    const again = await openSkill(computer);
    expect(again.shows()).toBe('Mine');
    expect(await again.save()).toBe(conflict);
    expect(computer.content()).toBe('Theirs');

    await again.close();
    expect(hasFieldDrafts()).toBe(false);
    await again.leave();
});

function skillOnComputer() {
    const versions = ['Original'];
    const file = () => ({ content: versions.at(-1), hash: `h${versions.length}` });
    return {
        answer: ({ input, path }: RecordedCall) => {
            if (path === 'agent.updateSkillFile') {
                const { content, expectedHash } = input as {
                    content: string;
                    expectedHash: string;
                };
                if (expectedHash !== file().hash) {
                    throw new TRPCClientError(conflict, {
                        result: {
                            error: { code: -32_009, data: { code: 'CONFLICT' }, message: conflict },
                        },
                    });
                }
                versions.push(content);
            }
            return file();
        },
        content: () => versions.at(-1),
        edit: (content: string) => versions.push(content),
    };
}

async function openSkill(computer: ReturnType<typeof skillOnComputer>) {
    const { harness, hook, mounted } = await mountCallHook(() => {
        const file = useSkillFile('srv_1', 'agt_1', 'release', true);
        return {
            draft: useSkillDraft('agt_1', 'release', file.data),
            save: useSkillSave('srv_1', 'agt_1', 'release').save,
        };
    }, computer.answer);
    await harness.act(flushed);
    return {
        close: () => harness.act(async () => hook().draft.discard()),
        leave: mounted.unmount,
        save: async () => {
            const { draft, save } = hook();
            const outcome = { said: 'saved' };
            await harness.act(async () => {
                await draft.settle(save(draft.value, draft.hash)).catch((refusal: Error) => {
                    outcome.said = refusal.message;
                });
                await flushed();
            });
            return outcome.said;
        },
        shows: () => hook().draft.value,
        type: (text: string) => harness.act(async () => hook().draft.change(text)),
    };
}
