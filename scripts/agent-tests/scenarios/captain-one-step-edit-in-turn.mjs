import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentWorkspacePath } from '../author.mjs';
import {
    awaitQuiet,
    crewStartedBy,
    openCrewLedger,
    postsOutside,
    runTasksOnAgentMachine,
} from '../crew.mjs';
import { withRoutingEvidence } from '../routing-evidence.mjs';
import { defineScenario } from '../scenario.mjs';

const repositoryRoot = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const fileName = 'launch-notes.md';
const broken = '# Bluebird launch\n\nShipping to independant bookstores on Tuesday.\n';

export default defineScenario({
    agents: [{ kind: 'worker' }],
    contract:
        'A one-step edit asked in the Captain chat is made by the Captain in its own turn: the file is fixed, no crew Task starts, and the Captain posts only in the Captain chat.',
    name: 'captain-one-step-edit-in-turn',
    run: withRoutingEvidence(async ({ agents, expect, kit, log, settleTurn }) => {
        const [captain] = agents;
        const workspace = agentWorkspacePath({
            agentId: captain.id,
            repositoryRoot,
            serverId: kit.serverId,
        });
        if (!existsSync(workspace)) {
            throw new Error(
                `No workspace for Agent ${captain.id} at ${workspace}; this scenario needs the Agent on this worktree's dev Computer.`
            );
        }
        const notes = path.join(workspace, fileName);
        await writeFile(notes, broken);
        const channel = await kit.createChannel({ agentIds: [captain.id] });
        await runTasksOnAgentMachine(kit, { agent: captain, projectId: channel.id });
        const chatId = await kit.trackChat(captain.ownChatId);
        await awaitQuiet(kit, captain.id);
        const ledger = openCrewLedger();
        try {
            log('asking for the one-step edit');
            const asked = await kit.harness.send(
                chatId,
                `Can you fix the typo in ${fileName} in your workspace? "independant" should be "independent".`
            );
            const turn = await settleTurn(captain.id);
            expect(turn.status, 'Captain turn completed').toBe('completed');

            const fixed = await readFile(notes, 'utf8');
            expect(fixed.includes('independent bookstores'), 'the file is fixed').toBe(true);
            expect(fixed.includes('independant'), 'the typo is gone').toBe(false);

            const tasks = await crewStartedBy(kit, captain.id, asked.message.createdAt);
            log(`Tasks started: ${tasks.map((task) => task.shortId).join(', ') || 'none'}`);
            expect(tasks, 'crew Tasks the Captain started').toHaveLength(0);

            const posts = await ledger.postsBy(captain.id, { runIds: turn.runIds });
            log(`Captain posts: ${posts.map((post) => post.chatKind).join(', ') || 'none'}`);
            expect(
                postsOutside(posts, [chatId]),
                'Captain posts outside the Captain chat'
            ).toHaveLength(0);
            expect(posts.length > 0, 'the Captain answers in the Captain chat').toBe(true);
        } finally {
            ledger.close();
        }
    }),
});
