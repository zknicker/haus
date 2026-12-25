import { noLiteralTextSize } from './no-literal-text-size.mjs';
import { testRule } from './rule-tester.mjs';

const filename = 'apps/website/src/features/chats/chat-panel.tsx';
const errors = [{ messageId: 'literalTextSize' }];

testRule('no-literal-text-size', noLiteralTextSize, {
    valid: [
        { code: 'const row = <p className="text-sm leading-none" />;', filename },
        { code: 'const row = <p className="text-[var(--ink)]" />;', filename },
        { code: 'const row = <p className="text-[#fff]" />;', filename },
        { code: "const size = 'text-[15px]';", filename: 'apps/site/src/page.tsx' },
    ],
    invalid: [
        { code: 'const row = <p className="font-mono text-[15px]" />;', filename, errors },
        { code: "const size = 'sm:text-[0.92em]';", filename, errors },
        { code: 'const row = <p className={`text-[length:1rem]`} />;', filename, errors },
    ],
});
