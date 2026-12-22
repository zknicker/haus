import { z } from 'zod';
import type { LoginCredentials } from '../secrets/login-items.ts';
import { withPage } from './login-page.ts';

export async function fillLogin(input: {
    signal: AbortSignal;
    port: number;
    origin: string;
    login: LoginCredentials;
    prepare(args: string[]): Promise<string>;
}) {
    const { origin, port, login, prepare } = input;
    const signal = AbortSignal.any([input.signal, AbortSignal.timeout(8000)]);
    const marker = `data-haus-${crypto.randomUUID()}`;
    await prepare(['eval', `document.documentElement.setAttribute('${marker}', '')`]);
    try {
        const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
            signal,
            redirect: 'error',
        });
        const targets = z
            .array(z.object({ type: z.string(), id: z.string(), url: z.string() }))
            .parse(await response.json());
        for (const target of targets) {
            if (
                target.type !== 'page' ||
                URL.parse(target.url)?.origin !== origin ||
                !/^[a-f0-9]+$/iu.test(target.id)
            ) {
                continue;
            }
            const result = await withPage(port, target.id, signal, async (send) => {
                const tree = await send('Page.getFrameTree');
                const {
                    frameTree: { frame },
                } = z
                    .object({
                        frameTree: z.object({
                            frame: z.object({ id: z.string(), url: z.string() }),
                        }),
                    })
                    .parse(tree);
                if (URL.parse(frame.url)?.origin !== origin) {
                    return 'other';
                }
                const world = await send('Page.createIsolatedWorld', {
                    frameId: frame.id,
                    worldName: marker,
                });
                const { executionContextId } = z
                    .object({ executionContextId: z.number() })
                    .parse(world);
                const call = async (functionDeclaration: string, values: string[]) => {
                    const result = await send('Runtime.callFunctionOn', {
                        executionContextId,
                        functionDeclaration,
                        arguments: values.map((value) => ({ value })),
                        returnByValue: true,
                    });
                    return z.object({ result: z.object({ value: z.string() }) }).parse(result)
                        .result.value;
                };
                if (
                    (await call(
                        'function(key){return document.documentElement.hasAttribute(key)?"yes":"no"}',
                        [marker]
                    )) !== 'yes'
                ) {
                    return 'other';
                }
                signal.throwIfAborted();
                return call(fillFields, [marker, origin, login.username, login.password]);
            });
            if (result === 'filled') {
                return;
            }
            if (result !== 'other') {
                break;
            }
        }
    } catch {
        input.signal.throwIfAborted();
        throw new Error('Could not verify the sign-in page. Check the tab before trying again.');
    } finally {
        await prepare(['eval', `document.documentElement.removeAttribute('${marker}')`]).catch(() =>
            console.warn('Could not clear the temporary autofill marker.')
        );
    }
    throw new Error(
        'No unambiguous sign-in fields on the matching HTTPS page. Check the address and form.'
    );
}

const fillFields = `
function fill(marker, origin, username, password) {
    if (
        window !== top ||
        location.origin !== origin ||
        !document.documentElement.hasAttribute(marker)
    )
        return 'changed';
    const visible = (field) =>
        !field.disabled &&
        !field.readOnly &&
        field.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        field.getClientRects().length;
    const inputs = Array.from(document.querySelectorAll('input')).filter(visible);
    const passwords = inputs.filter((el) => el.type === 'password');
    const pass = passwords[0];
    if (
        passwords.length > 1 ||
        pass?.autocomplete
            .split(' ')
            .some((value) => ['new-password', 'one-time-code'].includes(value))
    )
        return 'ambiguous';
    const names = inputs.filter(
        (el) =>
            ['text', 'email', 'tel'].includes(el.type) &&
            (!pass || el.form === pass.form) &&
            (el.autocomplete === 'username' ||
                el.type === 'email' ||
                el.autocomplete === 'email' ||
                /^(login|username|user|email)$/i.test(el.name || el.id))
    );
    const user = names[0];
    if (
        names.length > 1 ||
        (!pass && !user) ||
        (user && (!username || (user.value && user.value !== username)))
    )
        return 'ambiguous';
    const form = (pass || user).form;
    if (form && new URL(form.action, location.href).origin !== origin) return 'changed';
    if (user) user.value = username;
    if (pass) pass.value = password;
    for (const input of [user, pass].filter(Boolean)) {
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return 'filled';
}
`;
