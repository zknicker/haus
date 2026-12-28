import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunnerUpFrame } from '@haus/api';
import { codexHarnessOn } from '../codex/codex-harness.fixture.ts';
import { type Answer, openAiStandIn } from '../codex/codex-stand-in.ts';
import { openDispatchLedger } from '../dispatch/ledger.ts';
import { createJournalUploads } from '../journal/journal-uploads.ts';
import type { RunnerLink } from '../run-context.ts';
import { cleanups, runnerToken, type StandInRoutes, serverStandIn } from '../runner-test-server.ts';
import { openServerLink } from '../server-link.ts';
import { createTurnHostWith } from '../turn/turn-host.ts';
import { createConnectionBook } from './connection-book.ts';
import { createCapacityReader } from './connection-capacity.ts';

export async function connectedRunner(
    answer: Answer,
    options: { authUrl?: string; dataDir?: string; usageRoutes?: StandInRoutes } = {}
) {
    const { authUrl, usageRoutes } = options;
    const server = serverStandIn(usageRoutes);
    const dataDir = options.dataDir ?? (await mkdtemp(join(tmpdir(), 'haus-runner-connections-')));
    if (!options.dataDir) {
        cleanups.push(() => rm(dataDir, { force: true, recursive: true }));
    }
    const book = createConnectionBook();
    let attached: ReturnType<typeof openServerLink> | null = null;
    const link: RunnerLink = { send: (frame) => attached?.link.send(frame) };
    const capacity = usageRoutes
        ? createCapacityReader({
              book,
              link,
              log: () => undefined,
              sources: { chatgptUrl: `${server.url}/backend-api/wham/usage`, dataDir },
          })
        : null;
    const openAi = openAiStandIn(answer);
    const codex = codexHarnessOn(openAi.origin, {
        ...(authUrl ? { authUrl } : {}),
        book,
        link,
        log: () => undefined,
    });
    const ledger = openDispatchLedger(dataDir);
    const journal = createJournalUploads({
        dataDir,
        environment: {},
        log: () => undefined,
        runnerToken,
    });
    const turnHost = createTurnHostWith({
        book,
        ...(capacity ? { capacity } : {}),
        dataDir,
        factory: codex.factory,
        journal,
        ledger,
        link,
        log: () => undefined,
        release: codex.release,
    });
    await turnHost.recover(await ledger.recover());
    const opened = openServerLink({
        book,
        config: { dataDir, runnerToken, serverUrl: server.url },
        journal,
        ledger,
        log: () => undefined,
        reconnectDelaysMs: [0],
        turnHost,
    });
    attached = opened;
    const close = async () => {
        void opened.close();
        await codex.close();
    };
    cleanups.push(close);
    await opened.ready;
    await server.frame('runner-inventory');
    return {
        book,
        close,
        codex,
        dataDir,
        journal,
        link: opened,
        openAi,
        server,
        turns: turnHost.turns,
        unread(type: RunnerUpFrame['type']) {
            return server.received.filter((frame) => frame.type === type);
        },
    };
}
