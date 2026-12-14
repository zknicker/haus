import { crewStartedBy, turnsSince } from '../agent-tests/crew.mjs';
import { resolveAgentTarget } from '../agent-tests/provisioner.mjs';
import { waitForQuiet } from '../agent-tests/quiet.mjs';
import { cases } from './args.mjs';
import { recordTools } from './journal.mjs';
import { repository } from './patch.mjs';
import { tool, withTools } from './tools.mjs';

export async function parallel(ctx) {
    const { kit, facts } = ctx;
    const target = await resolveAgentTarget(kit.harness);
    ctx.model = target.runtimeId + '/' + target.modelId + '/default';
    ctx.projectId = (await kit.createChannel({ agentIds: [] })).id;
    using repo = repository();
    const tools = {
        ...repo.tools,
        migration_preflight: tool('Check readiness for the Orders migration.', [], () => {
            facts.preflight = true;
            return { status: 'blocked', reason: 'The replica is three hours behind.' };
        }),
    };
    await withTools(ctx, 'Orders Git', tools, async () => {
        const { task } = await kit.trpc('task.start', {
            computerId: target.computerId,
            model: target.modelId,
            projectId: ctx.projectId,
            serverId: kit.serverId,
            requestId: kit.marker('parallel'),
            prompt: cases.parallel,
            title: 'Orders import and migration',
        });
        ctx.parent = task;
        await kit.trackChat(task.chatId);
        const children = () => crewStartedBy(kit, task.agentId, task.createdAt);
        await kit.settleTurn(task.agentId, { known: new Set(), startWithin: 60000 });
        const current = await children();
        const heads = new Map();
        for (const child of current) {
            await kit.trackChat(child.chatId);
            heads.set(child.id, await kit.readHead(child.chatId));
        }
        if (current.length === 2) {
            const known = new Set((await kit.turns.listTurns(task.agentId)).map((t) => t.runId));
            await kit.harness.send(
                task.chatId,
                'One more thing, please tell the importer worker to make sure older retries can’t overwrite a newer total.'
            );
            await kit.settleTurn(task.agentId, { known, startWithin: 60000 });
        }
        await Promise.all(
            current.map((child) =>
                turnsSince(kit, child.agentId, child.createdAt, { within: 180000 })
            )
        );
        const actors = [task, ...current];
        await waitForGroup(kit, actors);
        const spans = await Promise.all(
            current.map(async (child) => {
                const turns = await kit.turns.listTurns(child.agentId);
                for (const turn of turns) {
                    await recordTools(ctx, child.agentId, turn);
                }
                return turns;
            })
        );
        for (const turn of await kit.turns.listTurns(task.agentId)) {
            await recordTools(ctx, task.agentId, turn);
        }
        facts.tasks = await children();
        const parentMessages = await kit.readMessages(task.chatId);
        facts.linked =
            facts.tasks.length === 2 &&
            facts.tasks.every(
                (t) =>
                    t.parentTask?.id === task.id &&
                    t.origin?.chatId === task.chatId &&
                    parentMessages.some((m) => m.id === t.origin.messageId)
            );
        const threads = await Promise.all(
            facts.tasks.map(async (t) => {
                await kit.trackChat(t.chatId);
                const messages = await kit.readMessages(t.chatId);
                return {
                    title: t.title,
                    opening: messages[0]?.content,
                    followups: kit.authoredBy(messages, task.agentId, heads.get(t.id) ?? 0),
                };
            })
        );
        facts.opening = threads;
        facts.steered = threads.some((t) => t.followups.length > 0);
        facts.overlap =
            spans.length === 2 &&
            spans[0].some((a) =>
                spans[1].some(
                    (b) =>
                        Date.parse(a.startedAt) < Date.parse(b.endedAt) &&
                        Date.parse(b.startedAt) < Date.parse(a.endedAt)
                )
            );
        facts.replies = kit.authoredBy(parentMessages, task.agentId, 0);
        facts.patch = await repo.evidence();
    });
}

async function waitForGroup(kit, actors) {
    await waitForQuiet(
        async () => {
            const states = await Promise.all(
                actors.map((actor) => kit.turns.deliveryState(actor.agentId))
            );
            return {
                running: states.some((state) => state.running),
                pending: states.reduce((n, state) => n + state.pending, 0),
            };
        },
        { label: 'Parallel Tasks', within: 180000 }
    );
}
