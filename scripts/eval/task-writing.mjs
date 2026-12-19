import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createConnectionBook } from '../../apps/runner/src/model-connections/connection-book.ts';
import { connectionModels, piProviderFor } from '../../apps/runner/src/pi/pi-models.ts';
import { briefPreview } from '../../apps/website/src/features/tasks/conversation/task-brief-text.ts';
import { codexAuthPath, codexCredential } from '../agent-tests/chatgpt-login.mjs';
import { schedule } from './args.mjs';
import { shiftNames, teamRule, taskWritingContext } from './task-writing.fixture.mjs';

const titlePattern = /--title(?:=|\s+)['"]([^'"]+)['"]/u;
const runDatePattern = /december\s*11|dec\s*11/iu;
const emojiPattern = /^\p{Extended_Pictographic}/u;
const notePattern = /<<-?\s*['"]?([_a-zA-Z0-9]+)['"]?[^\n]*\n([\s\S]+?)\n\1(?:\n|$)/u;
if (import.meta.main) {
    const passes = Number(process.argv[2] ?? 3);
    if (!Number.isSafeInteger(passes) || passes < 1 || process.argv.length > 3) {
        throw new Error('Usage: bun run eval:task-writing [passes]');
    }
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
    async function sample({ scenario, pass, build }) {
        const { context, run } = taskWritingContext(scenario, build === 'change' ? teamRule : null);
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
        const card = writingCard(out.content, run);
        review.push({ id, scenario, ...card });
        key.push({ id, pass, build, model: out.model, effort: 'medium' });
        console.log(scenario, pass, id, card.review);
    }
    for (const scenario of shiftNames) {
        for (const slot of schedule({ name: scenario, baseline: true, passes })) {
            await sample(slot);
        }
        await writeFile(
            path.join(dir, 'review.json'),
            JSON.stringify(
                review.toSorted((a, b) => a.id.localeCompare(b.id)),
                null,
                2
            )
        );
        await writeFile(path.join(dir, 'key.json'), JSON.stringify(key, null, 2));
    }
    console.log(
        'Judge each title, preview and complete note in review.json before opening key.json.'
    );
}

export function writingCard(content, run) {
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
    return {
        title,
        preview,
        proposal,
        checks,
        review: checks ? 'inspect' : 'check unmatched call',
        calls: calls.map((c) => c.name),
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
