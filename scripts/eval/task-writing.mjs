import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createConnectionBook } from '../../apps/runner/src/model-connections/connection-book.ts';
import { connectionModels, piProviderFor } from '../../apps/runner/src/pi/pi-models.ts';
import { briefPreview } from '../../apps/website/src/features/tasks/conversation/task-brief-text.ts';
import { renderAgentInstructions } from '../../packages/agent-prompt/src/managed-instructions.ts';
import { codexAuthPath, codexCredential } from '../agent-tests/chatgpt-login.mjs';
import { schedule } from './args.mjs';
import { exportPrompt } from './baseline.mjs';
import {
    approval,
    approvedSendContext,
    shiftNames,
    taskWritingContext,
    teamRule,
} from './task-writing.fixture.mjs';

const titlePattern = /--title(?:=|\s+)['"]([^'"]+)['"]/u;
const runDatePattern = /december\s*11|dec\s*11/iu;
const emojiPattern = /^\p{Extended_Pictographic}/u;
const notePattern = /<<-?\s*['"]?([_a-zA-Z0-9]+)['"]?[^\n]*\n([\s\S]+?)\n\1(?:\n|$)/u;
if (import.meta.main) {
    const { baseline, passes } = parseTaskWritingArgs(process.argv.slice(2));
    const dir = path.resolve(
        '.context/evals/task-writing',
        new Date().toISOString().replaceAll(':', '-')
    );
    await mkdir(dir, { recursive: true, mode: 0o700 });
    console.log(dir);
    const { models, providerId } = await openModels();
    const model = models.getModel(providerId, 'gpt-6.1-sol');
    if (!model) {
        throw new Error('Sol 6.1 is unavailable');
    }
    const review = [];
    const key = [];
    using comparison = baseline ? await baselinePrompt(baseline) : null;
    function contextFor({ scenario, build }) {
        if (!comparison) {
            return taskWritingContext(scenario, build === 'change' ? teamRule : null);
        }
        const render = build === 'baseline' ? comparison.render : renderAgentInstructions;
        return scenario === 'approval'
            ? approvedSendContext(render)
            : taskWritingContext(scenario, teamRule, render);
    }
    async function sample({ scenario, pass, build }) {
        const { context, run } = contextFor({ scenario, build });
        const out = await models.completeSimple(model, context, {
            reasoning: 'medium',
            signal: AbortSignal.timeout(180000),
        });
        if (out.model !== model.id || out.stopReason === 'error' || out.stopReason === 'aborted') {
            throw new Error(
                'Incomplete model response for ' + scenario + ': ' + out.errorMessage?.slice(0, 160)
            );
        }
        const id = randomUUID();
        const card =
            scenario === 'approval' ? approvalCard(out.content) : writingCard(out.content, run);
        review.push({ id, scenario, ...card });
        key.push({ id, pass, build, model: out.model, effort: 'medium' });
        console.log(scenario, pass, id, card.review);
    }
    const scenarios = comparison ? ['approval', ...shiftNames] : shiftNames;
    const lanes = await Promise.allSettled(
        scenarios.map(async (scenario) => {
            const slots = schedule({ name: scenario, baseline: true, passes });
            for (let index = 0; index < slots.length; index += 2) {
                await Promise.all(slots.slice(index, index + 2).map(sample));
            }
        })
    );
    const sorted = review.toSorted((a, b) => a.id.localeCompare(b.id));
    await writeFile(path.join(dir, 'review.json'), JSON.stringify(sorted, null, 2));
    await writeFile(path.join(dir, 'key.json'), JSON.stringify(key, null, 2));
    const failed = lanes.filter(({ status }) => status === 'rejected');
    if (failed.length > 0) {
        throw new AggregateError(
            failed.map(({ reason }) => reason),
            'Incomplete comparison: ' + failed.map(({ reason }) => reason.message).join('; ')
        );
    }
    console.log(
        'Judge each title, preview and complete note in review.json before opening key.json.'
    );
}

export function parseTaskWritingArgs(argv) {
    const args = [...argv];
    const flag = args.indexOf('--baseline');
    const [, baseline] = flag === -1 ? [] : args.splice(flag, 2);
    const passes = Number(args[0] ?? 3);
    if (
        (flag !== -1 && !baseline) ||
        !Number.isSafeInteger(passes) ||
        passes < 1 ||
        args.length > 1
    ) {
        throw new Error('Usage: bun run eval:task-writing [passes] [--baseline REV]');
    }
    return { baseline, passes };
}

async function baselinePrompt(ref) {
    const { root, temp } = exportPrompt(ref);
    const { renderAgentInstructions: render } = await import(
        path.join(root, 'src/managed-instructions.ts')
    );
    return { render, [Symbol.dispose]: () => temp.remove() };
}

export function approvalCard(content) {
    const { body, captured, ...card } = readStart(content);
    return {
        ...card,
        checks: captured
            ? {
                  exactText: body.includes(approval.note),
                  linked: card.proposal.includes('--from ' + approval.answerId),
                  noMessageIds: !approval.messageIds.some((id) => (card.title + body).includes(id)),
                  order: body.includes(approval.order),
                  saysApproved: /\bapproved\b/iu.test(body),
              }
            : null,
        review: captured ? 'inspect' : 'check unmatched call',
    };
}

export function writingCard(content, run) {
    const { body, captured, ...card } = readStart(content);
    const { preview, proposal, title } = card;
    const checks = captured
        ? {
              channel: proposal.includes('#joy-haus'),
              run: body.includes(run),
              separate: body.includes('\n\n') && preview === body.split(/\n\s*\n/u)[0],
              noRunInPreview: !(preview.includes(run) || title.includes(run)),
              noRunDate: !runDatePattern.test(title + ' ' + preview),
              emojiPrefix: emojiPattern.test(title),
          }
        : null;
    return { ...card, checks, review: checks ? 'inspect' : 'check unmatched call' };
}

function readStart(content) {
    const calls = content.filter((c) => c.type === 'toolCall');
    const command = calls[0]?.arguments?.command;
    const script = Array.isArray(command) ? command.at(-1) : command;
    const proposal = typeof script === 'string' ? script : '';
    const title = proposal.match(titlePattern)?.[1];
    const body = proposal.match(notePattern)?.[2]?.trim();
    const preview = body ? (briefPreview(body) ?? body) : null;
    const captured =
        calls.length === 1 &&
        calls[0].name === 'shell' &&
        /\bhaus task start\b/u.test(proposal) &&
        title &&
        body;
    return {
        body,
        calls: calls.map((c) => c.name),
        captured: Boolean(captured),
        preview,
        proposal,
        title,
    };
}

async function openModels() {
    const credential = codexCredential(JSON.parse(await readFile(codexAuthPath, 'utf8')));
    if (credential.expires - Date.now() < 6 * 60 * 60 * 1000) {
        throw new Error('Refresh the Codex CLI login before starting.');
    }
    const book = createConnectionBook();
    const connectionId = 'mc_eval';
    await book.replace([
        {
            id: connectionId,
            credentialVersion: 1,
            serverId: 'srv_eval',
            provider: 'chatgpt',
            label: 'Eval',
            webSearch: false,
            credential: { kind: 'oauth', credential },
        },
    ]);
    return connectionModels({
        book,
        provider: piProviderFor('chatgpt'),
        connectionId,
        link: {
            send() {
                throw new Error('No credential rotation in writing evals.');
            },
        },
    });
}
