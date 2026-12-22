import { describe, expect, test } from 'bun:test';
import type { LoginVault, LoginCredentials } from '../secrets/login-items.ts';
import { browserLogin } from './logins.ts';
import { planBrowserInvocation } from './tab-plan.ts';

const site = { url: 'https://billing.example.com/login', autofillBehavior: 'ExactDomain' };
const item = { id: 'first', title: 'My business', websites: [site] };
const login = { ...item, username: 'demo-user', password: 'test-only' };
function fixture() {
    const reads: string[] = [];
    const fills: string[] = [];
    const page = {
        url: 'https://billing.example.com/pay',
        async fill(origin: string, entry: LoginCredentials) {
            fills.push(origin + ' ' + entry.title);
        },
    };
    function vault(record = login) {
        return {
            async list() {
                return [record];
            },
            async get(id) {
                reads.push(id);
                return record;
            },
        } satisfies LoginVault;
    }
    return { page, fills, reads, vault };
}
describe('browser logins', () => {
    test('explicit and current URL lookups return only matching titles without reading passwords', async () => {
        const { vault, page, reads } = fixture();
        const sources = [
            vault(),
            vault({
                ...login,
                title: 'Other',
                websites: [{ ...site, url: 'https://other.example.com' }],
            }),
        ];
        for (const args of [['logins'], ['logins', 'billing.example.com'], ['logins', site.url]]) {
            expect(await browserLogin(args, sources, args.length === 1 ? page : undefined)).toBe(
                'Saved logins for https://billing.example.com\n"My business"'
            );
        }
        expect(reads).toEqual([]);
    });
    test('a unique match fills without returning the credentials', async () => {
        const { vault, page, fills } = fixture();
        const result = await browserLogin(['autofill'], [vault()], page);
        expect(fills).toEqual(['https://billing.example.com My business']);
        expect(result).not.toContain(login.password);
        expect(result).not.toContain(login.username);
    });
    test('multiple vaults prompt for a title and resolve just that item', async () => {
        const { vault, page, reads, fills } = fixture();
        const sources = [vault(), vault({ ...login, id: 'second', title: 'Family' })];
        expect(await browserLogin(['autofill'], sources, page)).toContain('Family');
        expect(await browserLogin(['autofill', 'missing'], sources, page)).toContain('Choose');
        expect(reads).toEqual([]);
        await browserLogin(['autofill', 'Family'], sources, page);
        expect(reads).toEqual(['second']);
        expect(fills).toEqual(['https://billing.example.com Family']);
    });
    test('identical titles are ambiguous even when named', async () => {
        const { vault, page, reads } = fixture();
        await expect(
            browserLogin(['autofill', item.title], [vault(), vault()], page)
        ).rejects.toThrow('distinct titles');
        expect(reads).toEqual([]);
    });
    test('refuses insecure pages, unconfigured vaults and explicit target overrides', async () => {
        const { vault, page, reads } = fixture();
        await expect(browserLogin(['autofill'], [], page)).rejects.toThrow('No vault');
        await expect(
            browserLogin(['autofill'], [vault()], { ...page, url: 'http://billing.example.com' })
        ).rejects.toThrow('HTTPS');
        await expect(
            browserLogin(['autofill', item.title, site.url], [vault()], page)
        ).rejects.toThrow('Use logins');
        expect(reads).toEqual([]);
        expect(() =>
            planBrowserInvocation(['batch', 'autofill'], { label: 'work' }, [], [])
        ).toThrow('separately');
    });
    test.each([
        'https://billing.example.com.bad.test',
        'https://example.com',
        'http://billing.example.com',
        'https://billing.example.com:8443',
        'https://user@billing.example.com',
        'javascript:foo',
    ])('rejects a saved site %s', async (url) => {
        const { vault, page, reads } = fixture();
        expect(
            await browserLogin(
                ['autofill'],
                [vault({ ...login, websites: [{ ...site, url }] })],
                page
            )
        ).toContain('No saved login');
        expect(reads).toEqual([]);
    });
    test('honors never-fill and rechecks the freshly resolved website', async () => {
        const { vault, page, fills } = fixture();
        const blocked = { ...login, websites: [{ ...site, autofillBehavior: 'Never' }] };
        expect(await browserLogin(['logins'], [vault(blocked)], page)).toContain('No saved login');
        await expect(
            browserLogin(
                ['autofill'],
                [
                    {
                        ...vault(),
                        async get() {
                            return blocked;
                        },
                    },
                ],
                page
            )
        ).rejects.toThrow('changed');
        expect(fills).toEqual([]);
    });
});
