import { processBoundary } from './process-boundary.mjs';
import { testRule } from './rule-tester.mjs';

const webFile = 'apps/website/src/lib/haus-server.tsx';
const electronFile = 'apps/website/electron/main.cjs';
const serverFile = 'apps/server/src/index.ts';

const otherApp = [{ messageId: 'otherApp' }];
const electronWeb = [{ messageId: 'electronWeb' }];

testRule('process-boundary', processBoundary, {
    valid: [
        { code: "import { api } from '@haus/api';", filename: serverFile },
        { code: "import { db } from './db.ts';", filename: serverFile },
        { code: "import { x } from './haus-connection.ts';", filename: webFile },
        { code: "import { x } from '@/lib/time.ts';", filename: webFile },
        { code: "const x = require('./window-state.cjs');", filename: electronFile },
        {
            code: "import type { HausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: webFile,
        },
        {
            code: "import { type HausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: webFile,
        },
        {
            code: "const x = require('../../electron/app-menu.cjs');",
            filename: 'apps/website/src/lib/shortcuts.test.ts',
        },
        {
            code: "import { x } from '../apps/server/src/x.ts';",
            filename: 'scripts/deploy-haus-server.ts',
        },
    ],
    invalid: [
        {
            code: "import { hausRouter } from '../../../server/src/haus-api/router.ts';",
            filename: webFile,
            errors: otherApp,
        },
        {
            code: "import type { Db } from '../../../server/src/db.ts';",
            filename: webFile,
            errors: otherApp,
        },
        {
            code: "type Router = import('../../../server/src/db.ts').Db;",
            filename: webFile,
            errors: otherApp,
        },
        {
            code: "import { x } from '../../computer/src/x.ts';",
            filename: serverFile,
            errors: otherApp,
        },
        {
            code: "import type { HausRouter } from '../../server/src/haus-api/router.ts';",
            filename: 'apps/computer/src/index.ts',
            errors: otherApp,
        },
        { code: "import { x } from '@haus/runner';", filename: serverFile, errors: otherApp },
        {
            code: "const x = require('../src/lib/shortcuts.ts');",
            filename: electronFile,
            errors: electronWeb,
        },
        {
            code: "const x = await import('../../electron/app-menu.cjs');",
            filename: webFile,
            errors: electronWeb,
        },
        {
            code: "export * from '../../electron/app-menu.cjs';",
            filename: webFile,
            errors: electronWeb,
        },
    ],
});
