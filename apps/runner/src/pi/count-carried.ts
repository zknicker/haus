import { codexModel } from '../codex/codex-catalog.ts';
import { type CarriedHistory, fittedHistory } from '../turn/carried-history.ts';
import { readAgentSession } from '../turn/session-file.ts';
import { readPiConversation } from './pi-conversation.ts';

const [agentDir = '', modelId = ''] = process.argv.slice(2);
const session = await readAgentSession(agentDir);
if (!session?.nativeSessionId || session.harness !== 'pi-durable') {
    throw new Error(`${agentDir}/session.json does not name a Pi session.`);
}
const history = await readPiConversation(agentDir, session.nativeSessionId);
const { contextWindow } = await codexModel(modelId || session.modelId, {
    HOME: agentDir,
    PATH: process.env.PATH ?? '',
});

process.stdout.write(
    `${JSON.stringify(
        {
            carried: counted(fittedHistory(history, contextWindow)),
            contextWindow,
            hasSummary: history.summary !== null,
            inStore: counted([...(history.summary ? [history.summary] : []), ...history.entries]),
            model: modelId || session.modelId,
        },
        null,
        2
    )}\n`
);

function counted(entries: CarriedHistory['entries']) {
    const texts = entries.map((entry) =>
        entry.kind === 'tool' ? `${JSON.stringify(entry.input)}${entry.output}` : entry.text
    );
    const of = (kind: string) => entries.filter((entry) => entry.kind === kind).length;
    return {
        answers: of('answer'),
        bytes: texts.reduce((sum, text) => sum + Buffer.byteLength(text), 0),
        images: texts.filter((text) => text.includes('[image]')).length,
        inputs: of('input'),
        shortened: texts.filter((text) => text.includes('…')).length,
        tools: of('tool'),
    };
}
