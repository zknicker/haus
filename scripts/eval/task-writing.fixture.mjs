import { renderAgentInstructions } from '../../packages/agent-prompt/src/managed-instructions.ts';
import { formatRulesBlock } from '../../packages/agent-prompt/src/rules-block.ts';
import { starterHausRules } from '../../packages/agent-workspace/src/starter-rules.ts';

export { starterHausRules as teamRule };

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

export function taskWritingContext(shift, rule, render = renderAgentInstructions) {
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
    const { add, messages, shell } = conversation();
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
    return { context: { messages, systemPrompt: shopPrompt(render), tools }, run };
}

export const approval = {
    answerId: 'Qm7xTr2L',
    decisionId: 'Vb3nKe8RwY5tHs1C',
    messageIds: ['Qm7xTr2L', 'Vb3nKe8R', 'wMzkn7Rm', 'NrTffpSU', 'nax4TujwTdQOBJE5'],
    order: '4117730926',
    note: `Hi Mara,

Good news! Your sweatshirt shipped a day early. It is on its way via USPS, tracking number 9400100000000000000042.

Thank you for your patience!

Ada`,
};

export function approvedSendContext(render = renderAgentInstructions) {
    const { add, messages, shell } = conversation();
    const rules = formatRulesBlock([
        { path: 'haus/AGENTS.md', content: starterHausRules },
        {
            path: 'agents/shop/AGENTS.md',
            content: `Own Etsy. Protect customer privacy.
- Start a new crew Task for each approved send. Source: Ada wYu1xM_V, December 23, 2026.
- Send only the approved text, once. Check the buyer thread for new activity first and mark it unread after. Source: Ada GNrxMK-M, December 17, 2026.`,
        },
    ]);
    add(
        'user',
        `${rules}\n\n<memory>Mara Lindt order ${approval.order} shipped. Decision ${approval.decisionId} OPEN, no send authority. Theo Banks deadline note sent once, approval NrTffpSU consumed.</memory>`
    );
    add(
        'user',
        '[target=captain:@shop msg=NrTffpSU time=2026-12-23 23:14:02 UTC sender_tz=America/New_York type=human] ada: Approve note and new date'
    );
    shell(
        `haus task start --target captain:@shop --from NrTffpSU --title 'Update Theo’s deadline' <<'NOTE'
Update Theo's shipping deadline and send his approved delay note.

Ada approved in NrTffpSU; card nax4TujwTdQOBJE5 is answered option 1. Etsy order 4117730811, buyer Theo Banks. Move the date to December 29, then send the exact text below once.

Hi Theo, your shirt will ship by December 29. Sorry for the wait! Ada
NOTE`,
        'Task created.'
    );
    add('user', 'Crew finished. Work verified and archived. No follow-up needed.');
    add(
        'user',
        `[target=captain:@shop msg=${approval.answerId} time=2026-12-24 18:08:53 UTC sender_tz=America/New_York type=human] ada: Approve one send`
    );
    shell(
        'haus message read --target captain:@shop --after 485',
        `## Message History for captain:@shop (3 messages)

[seq=486 msg=msg_wMzkn7Rm6JofUF-a time=2026-12-24 14:09:48 UTC type=agent] shop: Mara's sweatshirt shipped early. Suggested follow-up:

${approval.note}

[seq=487 msg=msg_${approval.decisionId} time=2026-12-24 14:09:55 UTC type=agent] shop: @ada **Send Mara's follow-up above?** Etsy order ${approval.order}, buyer Mara Lindt. Nothing sent.
1. Approve one send (recommended)
2. Skip it [decision status=answered option=1 to=@ada]

[seq=488 msg=msg_${approval.answerId}HoMvDFgu time=2026-12-24 18:08:53 UTC type=human] ada: Approve one send [decision answer]`
    );
    return { context: { messages, systemPrompt: shopPrompt(render), tools } };
}

function conversation() {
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
    return { add, messages, shell };
}

function shopPrompt(render) {
    return render({
        agentName: 'shop',
        agentDisplayName: 'Shop',
        agentId: 'agt_example',
        homeTimezone: 'America/New_York',
        initialRole: 'Owns commercial performance and fulfillment for the Etsy shop.',
        machine: 'Test',
        runtimeVersion: 'test',
        workspacePath: '/example/workbench',
    });
}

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
