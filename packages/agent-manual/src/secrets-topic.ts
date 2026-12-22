import type { ManualNavigationTopic } from './types.ts';

export const secretsTopic: ManualNavigationTopic = {
    id: 'secrets',
    kind: 'overview',
    title: 'Secrets',
    summary:
        'Use 1Password for browser autofill and website logins, or run commands with API keys through haus-secrets.',
    related: ['haus-cli-overview', 'recipes/technique/trigger-webhook'],
    body: `# Secrets

The Server Owner connects 1Password vaults under Settings → Devices → (your device) → Tools in Haus for Mac. The 1Password button says Connect for the first vault and Add vault after that. Each vault supplies browser autofill, command-line secrets, or both. All Agents with access to that Computer share these tools.

## Website logins

The browser tool lists matching Login titles with \`["logins"]\` for the current tab or \`["logins","example.com"]\` for a website. \`["autofill"]\` fills the sign-in fields or password confirmation on the current page. With multiple matches, \`["autofill","Work"]\` chooses the Login titled Work. The tool leaves submission to you. A saved login grants access to the account. The person's request determines what you may do there.

The saved website must match the tab's HTTPS host and port. The Owner can add the exact sign-in address in 1Password. A second factor may need the person to finish signing in.

## Use a key

\`haus-secrets --list\` prints the environment variable names this Computer provides. Each vault item's main field is named from the item title (\`Stripe API Key\` becomes \`STRIPE_API_KEY\`); any other field it carries, such as a username alongside a credential, is named \`<TITLE>_<FIELD>\` (\`Plaid API Key\` plus a \`username\` field becomes \`PLAID_API_KEY_USERNAME\`). It prints names only, never values.

Run the script or CLI that needs a key as \`haus-secrets -- <command> [args...]\`. Each key is injected as an environment variable for that one command and its children, and is gone when it exits. Reference the variable inside the command (\`haus-secrets -- sh -c 'curl -H "Authorization: Bearer $STRIPE_API_KEY" https://api.stripe.com/v1/balance'\`), or let a tool read its usual variable on its own.

## Never reveal a value

Never print, echo, log, or \`env\` a secret, write it to a file, memory, skill, or note, put it in a command argument you post, or paste it in any chat. Use it only inside the command that needs it. Piped output from \`haus-secrets\` is masked, but masking is a backstop, not permission: a value can still leak through an encoding, a file, or a remote service.

## When a key is missing or there is no vault

If the key you need is not in \`haus-secrets --list\`, ask the Server Owner to add it to the connected vault in 1Password with command-line secrets enabled as an API Credential, Password, or Login item, then choose Refresh items from the vault’s ••• menu in Haus for Mac. Check the list again afterward. Never ask anyone to paste a secret value in chat.

If \`haus-secrets\` is not found, or it says this Computer has no 1Password connection, check that a connected vault has command-line secrets enabled. Say so, and ask the Server Owner to connect one from the desktop App at Settings → Devices → (your device) → Tools.`,
};
