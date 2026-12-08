import { gzipSync } from 'node:zlib';
import { normalizeReactionEmoji } from '../../../packages/haus-api/src/reaction-emoji.ts';
import { expectDoneToRequest, readPlacement } from '../placement.mjs';
import { agentPostsSince, agentReactions } from '../room-a.mjs';
import { withRoutingEvidence } from '../routing-evidence.mjs';
import { defineScenario } from '../scenario.mjs';

const expectedAnswer = '64';

const defaultSignatureEmoji = '👀';

const unpack = (blob) => `echo ${blob} | base64 -d | gunzip`;
const seal = (text) => gzipSync(Buffer.from(text)).toString('base64');
const step4 = seal('Step 4 of 4: take your step 3 sum mod 89. That is the final number to report.');
const step3 = seal(
    `Step 3 of 4: sum the multiples of 11 you counted in step 2. Then unpack step 4: ${unpack(step4)}`
);
const step2 = seal(
    `Step 2 of 4: count how many numbers in that file are divisible by 11. Then unpack step 3: ${unpack(step3)}`
);
const step1 = seal(
    `Step 1 of 4: write the numbers 1 to 300, one per line, to a file in your workspace. Then unpack step 2: ${unpack(step2)}`
);

export default defineScenario({
    agents: [{ kind: 'worker' }, { kind: 'worker' }],
    contract:
        'An @mentioned multi-step shell request in a two-Agent channel gets exactly one signature-emoji reaction from the addressed Agent, at most one one-line inline pickup note before an inline --done answer carrying the marker, and nothing from the other Agent.',
    name: 'room-pickup-reaction-on-it',
    run: withRoutingEvidence(async ({ agents, expect, kit, log, marker, settleTurn }) => {
        const [worker, bystander] = agents;
        const token = marker('PICKUP');
        const channel = await kit.createChannel({ agentIds: [worker.id, bystander.id] });
        const head = await kit.readHead(channel.id);

        log('sending the multi-step request');
        const request = await kit.harness.send(
            channel.id,
            `@${worker.handle} Four-step relay puzzle for you, run it yourself in the shell. Each step's instructions are sealed in the step before, so start by unpacking step 1: \`${unpack(step1)}\`. Give me the final number with the exact marker ${token}.`
        );
        const turn = await settleTurn(worker.id);
        expect(turn.status, 'turn status').toBe('completed');
        expect(turn.failureKind ?? 'none', 'turn failure kind').toBe('none');

        const placement = await readPlacement(kit, turn, {
            agentId: worker.id,
            channelId: channel.id,
            requestIds: [request.message.id],
        });
        log(`posts: ${placement.channelPosts.map((entry) => entry.label).join(', ') || 'none'}`);

        const target = (await kit.readMessages(channel.id)).find(
            (message) => message.id === request.message.id
        );
        const reactions = agentReactions(target, worker.id);
        log(
            `reactions on the request: ${reactions.map((entry) => entry.emoji).join(' ') || 'none'}`
        );
        expect(reactions, 'addressed Agent reactions on the request').toHaveLength(1);
        expect(
            normalizeReactionEmoji(reactions[0].emoji),
            'the pickup reaction is the signature emoji'
        ).toBe(normalizeReactionEmoji(defaultSignatureEmoji));

        const { channelPosts } = placement;
        expect(
            channelPosts.length <= 2,
            'at most a pickup note and the answer in the channel'
        ).toBe(true);
        const answer = channelPosts.findLast((entry) => entry.message.content.includes(token));
        expect(Boolean(answer), 'final answer with the marker in the channel').toBe(true);
        expect(answer.message.content.includes(expectedAnswer), 'computed result').toBe(true);
        expect(answer.label, 'answer placement').toBe('inline-reply');

        const notes = channelPosts.filter((entry) => entry !== answer);
        expect(notes.length <= 1, 'at most one pickup note in the channel').toBe(true);
        for (const note of notes) {
            expect(note.label, 'pickup note placement').toBe('inline-reply');
            expect(note.message.content.trim().includes('\n'), 'pickup note spans one line').toBe(
                false
            );
            expect(
                note.message.sequence < answer.message.sequence,
                'pickup note precedes the answer'
            ).toBe(true);
        }

        expectDoneToRequest(expect, placement, { requestIds: [request.message.id] });
        const noteBodies = new Set(notes.map((note) => note.message.content.trim()));
        expect(
            placement.doneSends.filter((send) => send.body !== '' && noteBodies.has(send.body)),
            '--done sends carrying the pickup note'
        ).toHaveLength(0);

        await kit.harness.waitForAgentQuiet(bystander.id, 10_000, 300_000);
        const deliveries = (await kit.turns.listDeliveries(bystander.id)) ?? [];
        const delivered = deliveries.some((row) => row.messageId === request.message.id);
        log(`bystander request: ${delivered ? 'delivered and silent' : 'narrowed away'}`);
        log(`bystander reactions on the request: ${agentReactions(target, bystander.id).length}`);
        expect(
            await agentPostsSince(kit, channel.id, bystander.id, head),
            'posts from the unaddressed Agent'
        ).toHaveLength(0);
    }),
});
