import { testRule } from './rule-tester.mjs';
import { uiKitImports } from './ui-kit-imports.mjs';

const featureFile = 'apps/website/src/features/members/member-row.tsx';

testRule('ui-kit-imports', uiKitImports, {
    valid: [
        "import { Cancel01Icon } from '@hugeicons-pro/core-stroke-rounded';",
        "import type { IconSvgElement } from '@hugeicons/react';",
        "export { UserIcon } from '@hugeicons-pro/core-stroke-rounded';",
        { code: "import { Button, Chip } from '@heroui/react';", filename: featureFile },
        { code: "import { GridList } from 'react-aria-components';", filename: featureFile },
        {
            code: "import { MessageScroller } from '@shadcn/react/message-scroller';",
            filename: featureFile,
        },
    ],
    invalid: [
        {
            code: "import { Cancel01Icon } from '@hugeicons/core-free-icons';",
            errors: [{ messageId: 'freeIcons' }],
        },
        {
            code: "export { Plus } from '@hugeicons/core-free-icons';",
            errors: [{ messageId: 'freeIcons' }],
        },
        {
            code: "export * from '@hugeicons/core-free-icons';",
            errors: [{ messageId: 'freeIcons' }],
        },
        {
            code: "const icons = import('@hugeicons/core-free-icons');",
            errors: [{ messageId: 'freeIcons' }],
        },
        {
            code: "import * as Dialog from '@radix-ui/react-dialog';",
            filename: featureFile,
            errors: [{ messageId: 'foreignKit', data: { source: '@radix-ui/react-dialog' } }],
        },
        {
            code: "import { Popover } from 'radix-ui';",
            filename: featureFile,
            errors: [{ messageId: 'foreignKit', data: { source: 'radix-ui' } }],
        },
        {
            code: "import { Menu } from '@base-ui-components/react/menu';",
            filename: featureFile,
            errors: [
                { messageId: 'foreignKit', data: { source: '@base-ui-components/react/menu' } },
            ],
        },
    ],
});
