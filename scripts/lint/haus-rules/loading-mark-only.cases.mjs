import { loadingMarkOnly } from './loading-mark-only.mjs';
import { testRule } from './rule-tester.mjs';

const feature = 'apps/website/src/features/chats/chat-panel.tsx';

testRule('loading-mark-only', loadingMarkOnly, {
    valid: [
        {
            code: "import { LoadingMark } from '../../components/ui/loading-mark.tsx';",
            filename: feature,
        },
        { code: "import { Button, Chip } from '@heroui/react';", filename: feature },
        { code: "import { ChatLoader, TextShimmer } from '@heroui-pro/react';", filename: feature },
        { code: "import type { LoaderProps } from '@heroui-pro/react';", filename: feature },
        { code: "import { Spinner } from './spinner.tsx';", filename: feature },
        {
            code: "import { Loader, type LoaderProps } from '@heroui-pro/react';",
            filename: 'apps/website/src/components/ui/loading-mark.tsx',
        },
    ],
    invalid: [
        {
            code: "import { Button, Spinner } from '@heroui/react';",
            filename: feature,
            errors: [{ messageId: 'loadingMark' }],
        },
        {
            code: "import { Loader } from '@heroui-pro/react';",
            filename: feature,
            errors: [{ messageId: 'loadingMark' }],
        },
        {
            code: "import { Loader as Busy } from '@heroui-pro/react/loader';",
            filename: feature,
            errors: [{ messageId: 'loadingMark' }],
        },
        {
            code: "export { Spinner } from '@heroui/react';",
            filename: feature,
            errors: [{ messageId: 'loadingMark' }],
        },
        {
            code: "import { Spinner } from '@heroui/react';",
            filename: 'apps/website/src/components/ui/working-mark.tsx',
            errors: [{ messageId: 'loadingMark' }],
        },
    ],
});
