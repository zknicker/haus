import { testRule } from './rule-tester.mjs';
import { workspaceBoundary } from './workspace-boundary.mjs';

const appFile = 'apps/website/src/lib/haus-connection.ts';
const desktopFile = 'apps/website/electron/main.cjs';
const serverFile = 'apps/server/src/chats/send.ts';
const computerFile = 'apps/computer/src/drive/pull.ts';
const runnerFile = 'apps/runner/src/turn/turn.ts';
const packageFile = 'packages/agent-cli/src/agent-cli.ts';

testRule('workspace-boundary', workspaceBoundary, {
    valid: [
        { code: "import { chatEvent } from '@haus/api';", filename: appFile },
        { code: "import { x } from './query-policy.ts';", filename: appFile },
        {
            code: "import type { HausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: appFile,
        },
        {
            code: "import { type HausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: appFile,
        },
        { code: "import { db } from '../postgres/db.ts';", filename: serverFile },
        { code: "import { api } from '@haus/api';", filename: serverFile },
        {
            code: "import { pull } from '../../computer/src/drive/pull.ts';",
            filename: 'apps/server/test/drive-folder-sync.test.ts',
        },
        {
            code: "import { x } from '../../../apps/website/src/agent-html/tokens.ts';",
            filename: 'packages/agent-workspace/src/visuals-tokens.test.ts',
        },
        {
            code: "import { bootstrap } from '../../server/src/postgres/bootstrap.ts';",
            filename: 'apps/website/e2e/start-haus-server.ts',
        },
        { code: "import { db } from '../../../server/src/db.ts';", filename: runnerFile },
        { code: "import { x } from '@haus/server';", filename: runnerFile },
        { code: "import { format } from '@haus/agent-prompt';", filename: packageFile },
        { code: "import { x } from './commands/x.ts';", filename: packageFile },
        { code: "import { x } from '../../server/src/x.ts';", filename: 'scripts/dev.ts' },
        { code: "import { Effect } from 'effect';", filename: serverFile },
        { code: "import { settle } from '@haus/effect';", filename: computerFile },
        {
            code: "import * as Otel from '@effect/opentelemetry';",
            filename: 'packages/effect/src/telemetry.ts',
        },
        { code: "import { Effect } from 'effect';", filename: 'apps/website/src/lib/x.test.ts' },
    ],
    invalid: [
        {
            code: "import { HausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: appFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "import type { Chat } from '../../../server/src/chats/chat.ts';",
            filename: appFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "import { x } from '../../../computer/src/x.ts';",
            filename: appFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "const m = await import('../../../runner/src/x.ts');",
            filename: appFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "import { x } from '@haus/server/src/x.ts';",
            filename: appFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "const x = require('../../server/src/x.ts');",
            filename: desktopFile,
            errors: [{ messageId: 'app' }],
        },
        {
            code: "import { x } from '../../../website/src/lib/x.ts';",
            filename: serverFile,
            errors: [{ messageId: 'server' }],
        },
        {
            code: "export { pull } from '../../../computer/src/drive/pull.ts';",
            filename: serverFile,
            errors: [{ messageId: 'server' }],
        },
        {
            code: "import { x } from '@haus/runner';",
            filename: serverFile,
            errors: [{ messageId: 'server' }],
        },
        {
            code: "import { db } from '../../../server/src/db.ts';",
            filename: computerFile,
            errors: [{ messageId: 'computer' }],
        },
        {
            code: "import { x } from '../../../computer/src/x.ts';",
            filename: runnerFile,
            errors: [{ messageId: 'runner' }],
        },
        {
            code: "import { tokens } from '../../../apps/website/src/agent-html/tokens.ts';",
            filename: packageFile,
            errors: [{ messageId: 'package' }],
        },
        {
            code: "import { x } from '@haus/website';",
            filename: packageFile,
            errors: [{ messageId: 'package' }],
        },
        {
            code: "import { x } from '../../agent-prompt/src/x.ts';",
            filename: packageFile,
            errors: [{ messageId: 'packagePath' }],
        },
        {
            code: "import { x } from '../../../../packages/haus-api/src/x.ts';",
            filename: serverFile,
            errors: [{ messageId: 'packagePath' }],
        },
        {
            code: "import { Effect } from 'effect';",
            filename: appFile,
            errors: [{ messageId: 'effect' }],
        },
        {
            code: "import { Schedule } from 'effect/Schedule';",
            filename: runnerFile,
            errors: [{ messageId: 'effect' }],
        },
        {
            code: "import { settle } from '@haus/effect';",
            filename: 'packages/haus-api/src/chat.ts',
            errors: [{ messageId: 'effect' }],
        },
        {
            code: "import { NodeRuntime } from '@effect/platform-node';",
            filename: 'packages/mcp-executor/src/worker.ts',
            errors: [{ messageId: 'effect' }],
        },
    ],
});
