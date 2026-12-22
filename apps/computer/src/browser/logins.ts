import type { LoginVault, LoginItem, LoginCredentials } from '../secrets/login-items.ts';

export interface LoginPage {
    url: string;
    fill(origin: string, login: LoginCredentials): Promise<void>;
}

export async function browserLogin(
    args: readonly string[],
    vaults: LoginVault[],
    page?: LoginPage
) {
    const [verb, selection] = parseCommand(args);
    const explicit = verb === 'logins' && selection;
    const origin = explicit ? website(selection) : httpsOrigin(page?.url);
    if (!origin) {
        throw new Error('Use an HTTPS website. Autofill uses the current tab.');
    }
    if (!vaults.length) {
        throw new Error(
            'No vault allows browser autofill on this Computer. The Server Owner can enable it in Device settings.'
        );
    }
    const matches = (
        await Promise.all(
            vaults.map(async (vault) =>
                (await vault.list())
                    .filter((item) => matchesOrigin(item, origin))
                    .map((item) => ({ item, vault }))
            )
        )
    ).flat();
    if (!matches.length) {
        return `No saved login matches ${origin}.`;
    }
    const options = matches.map(({ item }) => JSON.stringify(item.title)).join('\n');
    if (verb === 'logins') {
        return `Saved logins for ${origin}\n${options}`;
    }
    const selected = matches.filter(
        ({ item }) => selection === undefined || item.title === selection
    );
    if (selected.length !== 1) {
        if (selection && selected.length > 1) {
            throw new Error(
                'Multiple matching logins share that title. Ask the Owner to give them distinct titles in 1Password.'
            );
        }
        return `Choose a login for ${origin} with autofill [login title].\n${options}`;
    }
    const match = selected[0];
    if (!page || !match) {
        throw new Error('Open the sign-in page first.');
    }
    const login = await match.vault.get(match.item.id);
    if (
        login.id !== match.item.id ||
        login.title !== match.item.title ||
        !matchesOrigin(login, origin)
    ) {
        throw new Error('The saved login changed. Look up the login again.');
    }
    await page.fill(origin, login);
    return 'Filled the sign-in fields without pressing Submit.';
}

function website(input: string) {
    return httpsOrigin(input.includes('://') ? input : `https://${input}`);
}
function httpsOrigin(input: string | undefined) {
    if (!input || !/^https:\/\//iu.test(input)) {
        return null;
    }
    const url = URL.parse(input);
    return url && url.protocol === 'https:' && !url.username && !url.password ? url.origin : null;
}
function matchesOrigin(item: LoginItem, origin: string) {
    const sites = item.websites.filter((entry) => website(entry.url) === origin);
    return (
        sites.length > 0 &&
        sites.every(
            (site) =>
                site.autofillBehavior === 'AnywhereOnWebsite' ||
                site.autofillBehavior === 'ExactDomain'
        )
    );
}

function parseCommand(args: readonly string[]) {
    const [verb, selection] = args;
    if (args.length > 2 || selection?.trim() === '' || (verb !== 'logins' && verb !== 'autofill')) {
        throw new Error('Use logins [website] or autofill [login title].');
    }
    return args;
}
