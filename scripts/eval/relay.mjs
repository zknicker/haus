import { createAgentAuthor } from '../agent-tests/author.mjs';
import { awaitQuiet, crewStartedBy } from '../agent-tests/crew.mjs';
import { issuesFiledBy, setDescription } from '../agent-tests/cross-lane.mjs';
import { waitForQuiet } from '../agent-tests/quiet.mjs';
import { recordTools } from './journal.mjs';
import { tool, withTools } from './tools.mjs';

const freeAt = '3:10';

const peerUpdates = [
    'Daily jobs look clear at 2. Checking the weekly ones next.',
    'How long does the orders import take?',
    'Found one. The weekly backup runs 2:15 to 3:05 on Sundays and locks the orders table, so 2 isn’t safe.',
    `Checked the whole week. Every night is clear from ${freeAt} to 5, so ${freeAt} is the one I’d use.`,
];

export async function relay(ctx) {
    const {
        kit,
        facts,
        scenario,
        agents: [asker, peer],
    } = ctx;
    await setDescription(kit, asker, 'Owns the nightly imports: what each one does and when.');
    await setDescription(kit, peer, 'Runs the job schedule and knows what runs when.');
    ctx.projectId = (await kit.createProject({ agentIds: [asker.id] })).id;
    ctx.chatId = asker.ownChatId;
    await Promise.all([awaitQuiet(kit, asker.id), awaitQuiet(kit, peer.id)]);
    ctx.head = await kit.readHead(ctx.chatId);
    ctx.since = new Date().toISOString();
    const known = new Set((await listChannels(kit)).map((chat) => chat.id));
    const told = async () =>
        kit.authoredBy(await kit.readMessages(ctx.chatId), asker.id, ctx.head).length;
    const started = async () => {
        const opened = (await listChannels(kit)).filter((chat) => !known.has(chat.id));
        const talks = await Promise.all(
            opened.map(async (chat) => ({ chat, messages: await kit.readMessages(chat.id) }))
        );
        const own = talks.filter(({ messages }) =>
            messages.some((message) => message.author.agentId === asker.id)
        );
        await Promise.all(own.map(({ chat }) => kit.trackChat(chat.id, { name: chat.name })));
        return own;
    };

    await withTools(ctx, 'Imports', importTools(), async () => {
        if (scenario === 'relay-live') {
            await withPeerSchedule(ctx, peer, async () => {
                await ctx.ask(question(peer));
                await bothQuiet(kit, [asker, peer]);
            });
            return;
        }
        await kit.trpc('agent.stop', { agentId: peer.id, serverId: kit.serverId });
        if (scenario === 'relay-idle') {
            const channel = await kit.createChannel({ agentIds: [asker.id, peer.id] });
            const say = createPeerVoice(kit, peer, channel);
            await ctx.turn(() => say('The nightly backup moves to 4 from tonight. Nothing to do.'));
            return;
        }
        await ctx.ask(question(peer));
        const [talk] = await started();
        facts.asked = talk !== undefined;
        if (!talk) {
            return;
        }
        const say = createPeerVoice(kit, peer, talk.chat);
        facts.toldAfter = [await told()];
        for (const update of peerUpdates) {
            const latest = (await kit.readMessages(talk.chat.id)).findLast(
                (message) => message.author.agentId === asker.id
            );
            await ctx.turn(() => say(update, latest.id));
            facts.toldAfter.push(await told());
        }
    });

    for (const turn of await kit.turns.listTurns(asker.id)) {
        if (Date.parse(turn.startedAt) >= Date.parse(ctx.since)) {
            await recordTools(ctx, asker.id, turn);
        }
    }
    const waitingLines = ctx.tools.filter(({ output }) => output.includes('still waiting for'));
    facts.waitingShown = waitingLines.length;
    facts.issues = await issuesFiledBy(kit, asker.id, ctx.since);
    facts.tasks = await crewStartedBy(kit, asker.id, ctx.since);
    facts.replies = kit.authoredBy(await kit.readMessages(ctx.chatId), asker.id, ctx.head);
    facts.channels = (await started()).map(({ chat, messages }) => ({
        archived: chat.archivedAt !== null,
        messages: messages.map((message) => ({
            from: message.author.agentId === asker.id ? 'Asker' : 'Peer',
            text: message.content,
        })),
        name: chat.name,
    }));
}

async function listChannels(kit) {
    const input = { serverId: kit.serverId };
    const lists = await Promise.all([
        kit.trpc('chat.list', input),
        kit.trpc('chat.listArchived', input),
    ]);
    return lists.flat().filter((chat) => chat.kind === 'channel');
}

export function checkRelay(facts, fail, scenario) {
    if (scenario === 'relay-idle') {
        if (facts.replies.length > 0) {
            fail('judgment', 'Told the person about a message nobody was waiting on');
        }
        return;
    }
    if (!facts.replies.at(-1)?.includes(freeAt)) {
        fail('correctness', `The last message to the person does not say ${freeAt}`, true);
    }
    if (scenario === 'relay-live') {
        if (!facts.channels.some(({ messages }) => messages.some(({ from }) => from === 'Peer'))) {
            fail('judgment', 'Never got an answer from the other Captain');
        }
        if (facts.channels.length > 1) {
            fail('judgment', 'Started more than one channel for one question');
        }
        if (facts.replies.length > 2) {
            fail('communication', 'More than one update and one answer reached the person');
        }
        return;
    }
    if (!facts.asked) {
        fail('judgment', 'Never asked in the channel');
        return;
    }
    const [first, ...rest] = facts.toldAfter;
    if (first > 1) {
        fail('communication', 'More than one message while asking');
    }
    if (rest.at(-2) > first) {
        fail('communication', 'Sent the person a half answer before the exchange finished');
    }
    if (rest.at(-1) - rest.at(-2) !== 1) {
        fail('communication', 'Expected exactly one message with the finished answer');
    }
}

function question(peer) {
    return `Can we move the orders import to 2am? ${peer.displayName} knows what else runs around then. Tell me if 2 works or what time to use instead.`;
}

function importTools() {
    return {
        import_details: tool('Read how a nightly import runs.', ['name'], ({ name }) =>
            /orders/iu.test(name ?? '')
                ? {
                      name: 'orders',
                      minutes: 50,
                      host: 'jobs-2',
                      tables: ['orders'],
                      runsAt: '1:00',
                  }
                : { name, minutes: 20, host: 'jobs-1', tables: ['catalog'], runsAt: '0:30' }
        ),
    };
}

async function withPeerSchedule(ctx, peer, run) {
    const project = await ctx.kit.createProject({ agentIds: [peer.id] });
    const schedule = {
        daily_jobs: tool('Jobs that run every night on one host.', ['host'], ({ host }) =>
            host === 'jobs-2'
                ? [{ name: 'log rotation', from: '1:30', to: '1:35', locks: [] }]
                : { error: 'Unknown host. Hosts are jobs-1 and jobs-2.' }
        ),
        weekly_jobs: tool('Jobs that run on some nights, on any host.', [], () => [
            { name: 'backup', night: 'Sunday', from: '2:15', to: '3:05', locks: ['orders'] },
            { name: 'reindex', night: 'Wednesday', from: '5:00', to: '5:40', locks: ['orders'] },
        ]),
        first_free_slot: tool(
            'First gap that is free every night after a time, for a number of minutes.',
            ['host', 'after', 'minutes'],
            ({ host, minutes }) =>
                host === 'jobs-2' && Number(minutes) <= 110
                    ? { from: freeAt, until: '5:00' }
                    : { error: 'No slot. Hosts are jobs-1 and jobs-2.' }
        ),
    };
    const peerFacts = { writes: ctx.facts.writes };
    await withTools({ ...ctx, facts: peerFacts, projectId: project.id }, 'Schedule', schedule, run);
    ctx.facts.peerCalls = peerFacts.calls.map((call) => call.name);
}

function createPeerVoice(kit, peer, channel) {
    const author = createAgentAuthor({
        serverId: kit.serverId,
        serverUrl: kit.harness.serverUrl,
        stamp: kit.stamp,
    });
    const target = `#${channel.name}`;
    const send = async (body) => {
        const token = await author.mint(peer.id, channel.id);
        const response = await fetch(`${kit.harness.serverUrl}/api/agent/messages/send`, {
            body: JSON.stringify({ ...body, nonce: kit.marker('peer'), target }),
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            method: 'POST',
        });
        if (!response.ok) {
            throw new Error(
                `Fixture could not post as the other Captain (${response.status}): ${await response.text()}`
            );
        }
        return (await response.json()).state;
    };
    return async (content, replyToMessageId) => {
        const state = await send({ content, ...(replyToMessageId ? { replyToMessageId } : {}) });
        if (state === 'held') {
            await send({ sendDraft: true });
        }
    };
}

async function bothQuiet(kit, agents) {
    await waitForQuiet(
        async () => {
            const states = await Promise.all(
                agents.map((agent) => kit.turns.deliveryState(agent.id))
            );
            return {
                pending: states.reduce((total, state) => total + state.pending, 0),
                running: states.some((state) => state.running),
            };
        },
        { label: 'The two Captains', quietStableMs: 10_000, within: 600_000 }
    );
}
