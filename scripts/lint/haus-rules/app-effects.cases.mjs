import { appEffects } from './app-effects.mjs';
import { testRule } from './rule-tester.mjs';

const featureFile = 'apps/website/src/features/chats/chat-view.tsx';
const effect = "import { useEffect } from 'react';\nuseEffect(() => {}, []);";

testRule(
    'app-effects',
    appEffects,
    {
        valid: [
            { code: effect, filename: 'apps/website/src/hooks/shell/use-shell.ts' },
            {
                code: "import * as React from 'react';\nReact.useLayoutEffect(() => {});",
                filename: 'apps/website/src/components/ui/tooltip-group.tsx',
            },
            { code: effect, filename: 'apps/website/src/features/chats/chat-view.test.tsx' },
            { code: effect, filename: 'apps/server/src/x.ts' },
            {
                code: "import { useEffectEvent, useMemo } from 'react';\nuseMemo(() => 1, []);\nuseEffectEvent(() => {});",
                filename: featureFile,
            },
            { code: 'function useEffect() {}\nuseEffect();', filename: featureFile },
            {
                code: `${effect}\nuseEffect(() => {}, []);`,
                filename: featureFile,
                options: [{ allow: { 'apps/website/src/features/chats/chat-view.tsx': 2 } }],
            },
        ],
        invalid: [
            {
                code: effect,
                filename: featureFile,
                errors: [{ messageId: 'effect', data: { name: 'useEffect' } }],
            },
            {
                code: "import { useLayoutEffect as useBeforePaint } from 'react';\nuseBeforePaint(() => {});",
                filename: featureFile,
                errors: [{ messageId: 'effect', data: { name: 'useLayoutEffect' } }],
            },
            {
                code: "import React from 'react';\nReact.useEffect(() => {});",
                filename: 'apps/website/src/lib/app-auth.tsx',
                errors: [{ messageId: 'effect' }],
            },
            {
                code: "import * as React from 'react';\nReact.useInsertionEffect(() => {});",
                filename: 'apps/website/src/routes/app/agent-page.tsx',
                errors: [{ messageId: 'effect' }],
            },
            {
                code: `${effect}\nuseEffect(() => {}, []);`,
                filename: featureFile,
                options: [{ allow: { 'apps/website/src/features/chats/chat-view.tsx': 1 } }],
                errors: [{ messageId: 'effect' }, { messageId: 'effect' }],
            },
            {
                code: effect,
                filename: featureFile,
                options: [{ allow: { 'apps/website/src/features/chats/chat-view.tsx': 3 } }],
                errors: [{ messageId: 'staleCount', data: { count: '1' } }],
            },
        ],
    },
    'tsx'
);
