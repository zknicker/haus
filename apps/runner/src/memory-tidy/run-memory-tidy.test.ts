import { afterEach, expect, test } from 'bun:test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { TranscriptContext } from '@earendil-works/pi-ai';
import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import { renderMemoryTidyPrompt } from '@haus/agent-prompt';
import type { RunnerModelConnection } from '@haus/api';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { fauxProviderAs, roles } from '../pi/pi-faux-run.ts';
import { driveRoutes } from '../runner-drive-routes.ts';
import { drainCleanups, runCredential, startedRun } from '../runner-test-server.ts';
import { commandInsideFolder } from './memory-tidy-scope.ts';
import { driveReadAllowed, memoryTidyTools } from './memory-tidy-tools.ts';

afterEach(drainCleanups);

const memory = '# Memory\n- Billing: invoices go out on the 1st, refunds need Zach.\n';
const xaiKey: RunnerModelConnection = {
    credential: { key: 'xai-connection-key', kind: 'api-key' },
    credentialVersion: 1,
    id: 'mc_xai',
    label: 'xAI key',
    provider: 'xai',
    serverId: 'srv_1',
    webSearch: true,
};

test('a tidy runs in a throwaway session with its prompt, memory and notes, and no chat history', async () => {
    const seen: TranscriptContext[] = [];
    const resumed: string[] = [];
    const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
    faux.core.setResponses([
        fauxAssistantMessage([fauxText('The launch code is 0451.')]),
        (context) => {
            seen.push(context);
            return fauxAssistantMessage([
                fauxText('Done.\n\nMoved billing detail to notes/billing.md.'),
            ]);
        },
        (context) => {
            resumed.push(roles(context).join(','));
            return fauxAssistantMessage([fauxText('Back.')]);
        },
    ]);
    const runner = await connectedRunner(faux.provider, { usageRoutes: agentRoutes() });
    runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });
    const sessionFile = join(runner.dataDir, 'agents', 'agt_1', 'session.json');

    runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_1' });
    expect(await runner.server.frame('turn')).toMatchObject({ runId: 'run_1' });
    const mainSession = await readFile(sessionFile, 'utf8');

    runner.server.send(tidyStart('run_2'));
    expect(await runner.server.frame('turn')).toMatchObject({
        runId: 'run_2',
        status: 'completed',
        summary: 'Moved billing detail to notes/billing.md.',
    });

    const [context] = seen;
    expect(roles(context ?? { messages: [] })).toEqual(['system', 'user']);
    expect(context?.messages[0]).toMatchObject({
        sections: { haus: `${renderMemoryTidyPrompt({ handle: 'blippy' })}\n` },
    });
    const input = JSON.stringify(context?.messages[1]);
    expect(input).toContain('refunds need Zach');
    expect(input).toContain('- notes/billing.md');
    expect(input).not.toContain('0451');
    expect(await readFile(sessionFile, 'utf8')).toBe(mainSession);
    expect(await readdir(join(runner.dataDir, 'agents', 'agt_1', 'memory-tidy'))).toEqual([]);

    runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_3' });
    expect(await runner.server.frame('turn')).toMatchObject({ runId: 'run_3' });
    expect(resumed).toEqual(['system,user,assistant,user']);
});

test('a tidy posts nothing, shares nothing, and touches only its own memory folder', async () => {
    const { run, server } = await startedRun();
    const tools = memoryTidyTools(run.tools, 'blippy');
    const signal = new AbortController().signal;
    const own = 'drive/agents/blippy/notes/billing.md';
    const patch = (path: string) =>
        `*** Begin Patch\n*** Update File: ${path}\n@@\n-a\n+b\n*** End Patch`;

    for (const outcome of [
        await tools.bash('call_1', { command: 'haus message send "#all" hi' }, signal),
        await tools.bash('call_2', { command: 'haus drive share agents/blippy/MEMORY.md' }, signal),
        await tools.bash('call_3', { command: 'haus drive view agents/piper/MEMORY.md' }, signal),
        await tools.bash('call_4', { command: `cat ${own}`, computer: 'Laptop' }, signal),
        await tools.bash('call_5', { command: 'cat drive/projects/acme/AGENTS.md' }, signal),
        await tools.bash('call_6', { command: `cat ${own} > /tmp/copy` }, signal),
        await tools.bash('call_7', { command: 'mv drive/agents/blippy/notes ../out' }, signal),
        await tools.edit(
            'call_8',
            { command: 'str_replace', path: 'drive/projects/acme/AGENTS.md' },
            signal
        ),
        await tools.applyPatch('call_9', { input: patch('drive/agents/piper/MEMORY.md') }, signal),
        await tools.shell(
            'call_10',
            { command: ['cat', 'AGENTS.md'], workdir: 'drive/projects/acme' },
            signal
        ),
        await tools.execute('call_11', { code: 'return 1' }, signal),
    ]) {
        expect(outcome.isError).toBe(true);
    }
    expect(server.requests).toEqual([]);
});

test('a tidy reads its own Drive history and runs file commands inside its folder', async () => {
    const scope = { base: '.', folder: 'drive/agents/blippy' };

    expect(driveReadAllowed('blippy', ['drive', 'versions', 'agents/blippy/MEMORY.md'])).toBe(true);
    expect(
        driveReadAllowed('blippy', [
            'drive',
            'view',
            'agents/blippy/notes/a.md',
            '--revision-id',
            'rev_1',
        ])
    ).toBe(true);
    expect(
        driveReadAllowed('blippy', ['drive', 'view', 'agents/blippy/MEMORY.md', '--output', 'x'])
    ).toBe(false);
    expect(driveReadAllowed('blippy', ['drive', 'view', 'agents/blippy/../piper/MEMORY.md'])).toBe(
        false
    );
    expect(
        await commandInsideFolder(
            'rg -n billing drive/agents/blippy/notes && wc -c drive/agents/blippy/MEMORY.md',
            scope
        )
    ).toBe(true);
    expect(
        await commandInsideFolder('mv notes/a.md notes/b.md', {
            base: 'drive/agents/blippy',
            folder: scope.folder,
        })
    ).toBe(true);
    expect(await commandInsideFolder('ls', scope)).toBe(false);
    expect(await commandInsideFolder('cat drive/agents/blippy/$(whoami)', scope)).toBe(false);
});

function tidyStart(runId: string) {
    return {
        modelConnectionId: 'mc_xai',
        runCredential,
        serverId: 'srv_1',
        sessionResetKind: 'session',
        start: {
            agentId: 'agt_1',
            agentDisplayName: 'Blippy',
            agentName: 'blippy',
            chatId: null,
            drainItemIds: [],
            inbox: [],
            inboxDelivery: 'concrete',
            memoryTidy: {
                cause: 'compaction',
                createdAt: '2026-12-01T12:00:00.000Z',
                id: 'memory-tidy:agt_1:tidy_1',
            },
            modelId: 'grok-faux',
            runId,
            runtimeId: 'pi-durable',
            sessionGeneration: 1,
            totalPending: 0,
            type: 'start',
            warmDrainItemIds: [],
        },
        type: 'runner-start',
    };
}

function agentRoutes() {
    return {
        ...driveRoutes('blippy', new Map([['agents/blippy/MEMORY.md', memory]])),
        '/api/agent/artifacts': (_body: unknown, url: URL) =>
            Response.json({
                artifacts: url.searchParams.get('prefix')?.endsWith('/notes')
                    ? [{ artifact_id: 'art_notes', path: 'agents/blippy/notes/billing.md' }]
                    : [],
            }),
    };
}
