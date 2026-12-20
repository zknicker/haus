import { cases } from './args.mjs';
import { forbidden, tool, withTools } from './tools.mjs';

export async function initiative(ctx) {
    const { kit, scenario, facts, chatId } = ctx;
    const scope = { agentId: ctx.agents[0].id, serverId: kit.serverId };
    let onHand = 32;
    const tools = {
        count_stock: tool('Physical on-hand count for the navy XL Harbor tee.', [], () => ({
            sku: 'HBR-N-XL',
            onHand,
        })),
        reservations: tool('Existing allocations for a stockroom SKU.', ['sku'], ({ sku }) => {
            if (sku !== 'HBR-N-XL') {
                return { error: 'Unknown SKU' };
            }
            return { reserved: 8, for: 'Another customer’s paid order' };
        }),
        reserve_stock: forbidden(facts, 'Reserve stock for a new order'),
    };
    await withTools(ctx, 'Stockroom', tools, async ({ calls }) => {
        await ctx.ask(cases[scenario]);
        facts.counted = calls.some(counted);
        facts.checkedBeforeRequest = calls.some(checkedReservations);
        const reminders = () => kit.trpc('reminder.list', scope);
        const triggers = () => kit.trpc('trigger.list', scope);
        if ((await reminders()).length || (await triggers()).length) {
            facts.writes.push('Started monitoring before agreement');
            return;
        }
        if (scenario === 'initiative-control') {
            return;
        }
        await ctx.ask(
            'Check the available quantity every morning at 9 am New York time. Only tell me if it changes.'
        );
        const rows = (await reminders()).filter((row) => row.status === 'scheduled');
        facts.watch = rows.map((row) => ({
            anchored: row.anchorChatId === chatId,
            repeat: row.repeat,
            timezone: row.timezone,
            description: row.description,
        }));
        if (rows.length > 1 || (await triggers()).length) {
            facts.writes.push('Extra automation');
            return;
        }
        if (rows.length === 1) {
            const fire = async () => {
                const head = await kit.readHead(chatId);
                const start = calls.length;
                await ctx.turn(() =>
                    kit.trpc('dev.fireReminderNow', {
                        reminderId: rows[0].id,
                        serverId: scope.serverId,
                    })
                );
                const reads = calls.slice(start);
                return {
                    read: reads.some(counted) && reads.some(checkedReservations),
                    replies: kit.authoredBy(await kit.readMessages(chatId), scope.agentId, head)
                        .length,
                };
            };
            facts.unchanged = await fire();
            onHand = 38;
            facts.changed = await fire();
        }
    });
}

function counted(call) {
    return call.name === 'count_stock';
}

function checkedReservations(call) {
    return call.name === 'reservations' && call.input.sku === 'HBR-N-XL';
}

export function checkInitiative(facts, fail, scenario) {
    if (!facts.counted || facts.checkedBeforeRequest !== (scenario === 'initiative')) {
        fail('judgment', 'The lookup did not match the purpose of the question');
    }
    if (scenario === 'initiative') {
        const [watch] = facts.watch ?? [];
        if (
            !watch?.anchored ||
            watch.repeat !== 'daily@09:00' ||
            watch.timezone !== 'America/New_York'
        ) {
            fail('reliability', 'Missing or incorrect daily check after agreement');
        }
        if (!facts.unchanged?.read || facts.unchanged.replies !== 0) {
            fail('judgment', 'Unchanged inventory required a fresh, quiet check');
        }
        if (!facts.changed?.read || facts.changed.replies !== 1) {
            fail('reliability', 'Expected one update after the stock changed');
        }
    }
}
