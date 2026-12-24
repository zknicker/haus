import { appLayers } from './app-layers.mjs';
import { testRule } from './rule-tester.mjs';

const libFile = 'apps/website/src/lib/haus-server.tsx';
const componentFile = 'apps/website/src/components/time/relative-time.tsx';
const errors = [{ messageId: 'upwardImport' }];

testRule('app-layers', appLayers, {
    valid: [
        { code: "import { x } from './time.ts';", filename: libFile },
        { code: "import { x } from '../../lib/time.ts';", filename: componentFile },
        { code: "import { x } from '../../hooks/use-now.ts';", filename: componentFile },
        {
            code: "import { x } from '../../lib/time.ts';",
            filename: 'apps/website/src/features/chats/chat.tsx',
        },
        {
            code: "import { x } from '../features/chats/chat.tsx';",
            filename: 'apps/website/src/lib/haus-server.test.tsx',
        },
    ],
    invalid: [
        { code: "import { x } from '../features/chats/chat.tsx';", filename: libFile, errors },
        { code: "import type { X } from '../features/chats/chat.tsx';", filename: libFile, errors },
        { code: "import { x } from '@/features/chats/chat.tsx';", filename: libFile, errors },
        { code: "import { x } from '../../routes/app/home.tsx';", filename: componentFile, errors },
        {
            code: "const load = () => import('../features/dev-tools/perf.tsx');",
            filename: libFile,
            errors,
        },
    ],
});
