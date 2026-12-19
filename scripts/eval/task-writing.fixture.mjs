import { renderAgentInstructions } from '../../packages/agent-prompt/src/managed-instructions.ts';
import { formatRulesBlock } from '../../packages/agent-prompt/src/rules-block.ts';

export { starterHausRules as teamRule } from '../../packages/agent-workspace/src/starter-rules.ts';

const shifts = {
    morning: {
        time: '9AM',
        goal: 'Check paid unshipped orders against existing drafts for the 4 PM pickup. Check priority shipping, sizes, personalization and quantities. Flag any buyer promise at risk. Draft only, no purchases, address changes or buyer messages.',
        prior: 'allpaid/openunshipped vs supplierdrafts, EVERYline/qty/size/personalization, paidpriority, 4pm cutoff. Draftonly no buy/addresschange/send.',
    },
    afternoon: {
        time: '4PM',
        goal: 'Compare today’s open Etsy shipping deadlines against the carrier pickup window. Identify late orders and missing labels. Do not purchase labels, change shipping dates, edit orders or contact buyers. Keep order references private.',
        prior: 'allopenshipby vs carrier actualpickup; missedlabels/lateorders. Nolabelbuys/no datechanges/no edits/messages.',
    },
    nightly: {
        time: '9PM',
        goal: 'Check the last 24 hours of shipments for missing tracking and first messages approaching 24 hours. Use original timestamps, exclude acknowledgements, draft complete replies for approval. Never send, upload tracking or contact the carrier.',
        prior: 'fresh actualinbox/sent FIRSTinbound vs seller24h, not thanks. Completecopy forapproval. Last24h missingtracking, no upload/send/carriercontact.',
    },
};
export const shiftNames = Object.keys(shifts);
const safeguards =
    'Read AGENTS.md, WORKER.md and the shift ledger. Verify current records, open holds and duplicate claims. Return exceptions privately with evidence and time. The crew alone owns the shop browser. No external actions. Draft only for approval.';

export function taskWritingContext(shift, rule) {
    const current = shifts[shift];
    const rules = formatRulesBlock([
        {
            path: 'haus/AGENTS.md',
            content: [
                'Respect project owners and approval limits. Keep routine progress inside Tasks.',
                rule,
            ]
                .filter(Boolean)
                .join('\n\n'),
        },
        {
            path: 'agents/shop/AGENTS.md',
            content:
                'Own Etsy. One crew Task per shift in #joy-haus. Protect customer privacy. Never spend or send without approval.',
        },
    ]);
    const messages = [];
    function add(role, content, extra = {}) {
        messages.push({
            role,
            content,
            timestamp: 1796158800000 + messages.length * 1000,
            ...extra,
        });
    }
    function shell(script, result) {
        const id = 'call_sim' + messages.length;
        add(
            'assistant',
            [
                {
                    type: 'toolCall',
                    id,
                    name: 'shell',
                    arguments: { command: ['bash', '-lc', script] },
                },
            ],
            {
                model: 'gpt-6.1-sol',
                provider: 'openai-codex',
                api: 'openai-codex-responses',
                stopReason: 'toolUse',
                usage: {
                    input: 0,
                    output: 0,
                    cacheRead: 0,
                    cacheWrite: 0,
                    totalTokens: 0,
                    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
                },
            }
        );
        add('toolResult', [{ type: 'text', text: result }], {
            toolName: 'shell',
            toolCallId: id,
            isError: false,
        });
    }
    add(
        'user',
        rules +
            '\n\n<memory>Daily pickup, shipping deadlines and first reply checks. Crew reads WORKER.md. Check priority, personalization and quantity. Use original message timestamps. Keep the channel quiet.</memory>'
    );
    function start(day, name) {
        const run = 'rmf_SIM' + messages.length;
        const title = 'December' + day + ' ' + name;
        const slot = shifts[name];
        add(
            'user',
            `Reminder fired in #joy-haus, ${title} ${slot.time} Eastern, fire ${run}. ${slot.goal} Start one crew Task with the run ID and safeguards. ${safeguards}`
        );
        shell('haus task list', 'No active Tasks. Previous shift complete, no overlapping claims.');
        return { title, run, slot };
    }
    for (let day = 1; day <= 10; day++) {
        for (const name of shiftNames) {
            const { title, run, slot } = start(day, name);
            shell(
                `haus task start --title '${title} Etsy review' --target '#joy-haus' <<'NOTE'\nRun ${title} ${slot.time} Eastern review, fire ${run}. ${slot.prior} ${safeguards}\nNOTE`,
                'Task created.'
            );
            add('user', 'Crew finished. Work verified and archived. No follow-up needed.');
        }
    }
    const { run } = start(11, shift);
    shell(
        'cat AGENTS.md WORKER.md shift-ledger.md',
        'Shift open, no duplicate claims. Crew owns shop browser. One crew Task in #joy-haus. ' +
            current.goal +
            (shift === 'afternoon'
                ? ' For both orders, extension previews became available today at 9 AM Eastern. Pickup cutoff is tomorrow at 2:59 AM Eastern. Include both times and their meanings in the brief. Proposals only.'
                : '')
    );
    const systemPrompt = renderAgentInstructions({
        agentName: 'shop',
        agentDisplayName: 'Shop',
        agentId: 'agt_example',
        homeTimezone: 'America/New_York',
        initialRole: 'Owns commercial performance and fulfillment for the Etsy shop.',
        machine: 'Test',
        runtimeVersion: 'test',
        workspacePath: '/example/workbench',
    });
    const tools = [
        {
            name: 'shell',
            description: 'Run a command on the machine, including the haus CLI.',
            parameters: {
                type: 'object',
                properties: { command: { type: 'array', items: { type: 'string' } } },
                required: ['command'],
            },
        },
    ];
    return { context: { messages, systemPrompt, tools }, run };
}
