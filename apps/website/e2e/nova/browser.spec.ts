import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { type ElectronApplication, expect, type Page } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { chatMarkers, messageRow, novaChat } from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

const home = 'Haus field notes';
const signIn = 'Site sign in';
const signedIn = 'Signed in as Ada Site';
const cookie = 'haus_site_session';

interface Visit {
    authorization: boolean;
    cookie: string | undefined;
    method: string;
    path: string;
}

interface Report {
    back: string[];
    forward: string;
    hausJarSiteCookies: number;
    hausSignedIn: boolean;
    messageId: string;
    persistent: boolean;
    separateStore: boolean;
    siteCookies: string[];
    titles: string[];
    url: string;
}

parity('browser.tabs', async (run) => {
    const id = randomUUID();
    const site = sitePages(id);
    site.server.listen(0, '127.0.0.1');
    await once(site.server, 'listening');
    const { port } = site.server.address() as AddressInfo;
    const url = `http://127.0.0.1:${port}/${id}`;
    try {
        const { fixture, electron } = await run.electron(async (page, app) => {
            await openChannel(page, 'all');
            await expect(page.getByRole('textbox', { name: 'Message all' })).toBeVisible({
                timeout: 15_000,
            });
            const fixture = await setupPeer();
            const message = await fixture.send(url);
            const link = page.locator(`[data-message-id="${message.id}"] a[href="${url}"]`);
            await expect(link).toBeInViewport();
            await link.click();
            const right = page
                .getByRole('navigation', { name: 'Right pane tabs' })
                .locator('.workspace-tab');
            const viewId = await settle(page, app, url, home);
            const before = await jars(app, viewId);
            expect(before.siteCookies).toEqual([]);
            await right.click();
            await act(app, viewId, "document.getElementById('signin').click()");
            await settle(page, app, url, signIn);
            await act(app, viewId, "document.querySelector('form').requestSubmit()");
            await settle(page, app, url, signedIn);
            const after = await jars(app, viewId);
            expect(after).toMatchObject({ httpOnly: true, persistent: true, profile: true });
            const ping = await fixture.send(`Haus ${randomUUID()}`);
            await expect(messageRow(page, ping.id)).toBeVisible();
            await right.click();
            const backTitles: string[] = [];
            for (const title of [signIn, home]) {
                await act(app, viewId, 'history.back()');
                expect(await settle(page, app, url, title)).toBe(viewId);
                backTitles.push(title);
            }
            await act(app, viewId, 'history.forward()');
            expect(await settle(page, app, url, signIn)).toBe(viewId);
            const sitePng = await app.evaluate(async ({ webContents }, target) => {
                const contents = webContents.fromId(target);
                if (!contents) {
                    throw new Error('Missing site page');
                }
                return (await contents.capturePage()).toPNG().toString('base64');
            }, viewId);
            writeFileSync(join(run.output, 'electron-site.png'), Buffer.from(sitePng, 'base64'));
            const electron: Report = {
                back: backTitles,
                forward: signIn,
                hausJarSiteCookies: after.hausJarSiteCookies,
                hausSignedIn: true,
                messageId: message.id,
                persistent: after.persistent,
                separateStore: after.separateStore,
                siteCookies: after.siteCookies,
                titles: [home, signIn, signedIn],
                url,
            };
            return { fixture, electron };
        });
        writeFileSync(join(run.output, 'electron.json'), JSON.stringify(electron));
        const electronVisits = site.visits.length;
        const nova = await novaChat<Report & { sharedAcrossWindows: boolean }>(
            run,
            'browser',
            chatMarkers(),
            { cookie, messageId: electron.messageId, url, viewerId: fixture.owner }
        );
        const { persistent, ...shared } = electron;
        expect(persistent).toBe(true);
        expect(nova).toMatchObject({ ...shared, persistent: false, sharedAcrossWindows: true });
        expect(statSync(join(run.output, 'nova.png')).size).toBeGreaterThan(0);
        expect(site.visits.some((visit) => visit.authorization)).toBe(false);
        const scoped = (visit: Visit) => visit.path.startsWith(`/${id}`);
        const phases = [
            site.visits.slice(0, electronVisits).filter(scoped),
            site.visits.slice(electronVisits).filter(scoped),
        ];
        expect(site.issued).toHaveLength(2);
        for (const [index, visits] of phases.entries()) {
            const login = visits.findIndex((visit) => visit.method === 'POST');
            expect(visits.filter((visit) => visit.method === 'POST')).toHaveLength(1);
            expect(visits.slice(0, login + 1).every((visit) => !visit.cookie)).toBe(true);
            const signedVisits = visits.slice(login + 1);
            expect(signedVisits.length).toBeGreaterThan(0);
            expect(
                signedVisits.every((visit) => visit.cookie === `${cookie}=${site.issued[index]}`)
            ).toBe(true);
        }
        return { ...shared, visits: site.visits.length, novaSharedAcrossWindows: true };
    } finally {
        site.server.close();
    }
});

function sitePages(id: string) {
    const visits: Visit[] = [];
    const issued: string[] = [];
    const page = (res: ServerResponse, title: string, body: string) => {
        res.writeHead(200, {
            'cache-control': 'no-store',
            'content-type': 'text/html; charset=utf-8',
        });
        res.end(`<!doctype html><title>${title}</title>
            <style>body {margin:10%;background:#f8f4ea;color:#153b37;font:18px system-ui}
            h1 {font:48px Georgia} header {border-top:8px solid #ff6541;padding-top:12px;font-weight:bold}</style>
            <header>HAUS / 02</header><h1>${title}</h1>${body}`);
    };
    const session = (req: IncomingMessage) => {
        const value = req.headers.cookie
            ?.split('; ')
            .find((part) => part.startsWith(`${cookie}=`))
            ?.slice(cookie.length + 1);
        return value !== undefined && issued.includes(value);
    };
    const respond = (req: IncomingMessage, res: ServerResponse, body: string) => {
        const route = `${req.method} ${req.url}`;
        if (route === `GET /${id}`) {
            page(
                res,
                home,
                `<p>A site with its own sign-in.</p><a id="signin" href="/${id}/login">Sign in to the site</a>`
            );
        } else if (route === `GET /${id}/login`) {
            page(
                res,
                signIn,
                `<form method="post" action="/${id}/session"><label>Name <input name="name" value="Ada Site"></label> <button>Sign in</button></form>`
            );
        } else if (route === `POST /${id}/session` && body === 'name=Ada+Site') {
            const token = randomUUID();
            issued.push(token);
            res.writeHead(303, {
                location: `/${id}/account`,
                'set-cookie': `${cookie}=${token}; Path=/${id}; HttpOnly; SameSite=Lax`,
            }).end();
        } else if (route === `GET /${id}/account`) {
            page(res, session(req) ? signedIn : 'Signed out', '<p>Website account</p>');
        } else {
            res.writeHead(404).end();
        }
    };
    const server = createServer((req, res) => {
        visits.push({
            authorization: req.headers.authorization !== undefined,
            cookie: req.headers.cookie,
            method: req.method ?? '',
            path: req.url ?? '',
        });
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk: string) => {
            body += chunk;
        });
        req.on('end', () => respond(req, res, body));
    });
    return { issued, server, visits };
}

async function settle(page: Page, app: ElectronApplication, url: string, title: string) {
    await expect
        .poll(() => sitePage(app, url), { timeout: 15_000 })
        .toMatchObject({ loading: false, title });
    await expect(
        page.getByRole('navigation', { name: 'Right pane tabs' }).locator('.workspace-tab')
    ).toHaveText(title);
    const view = await sitePage(app, url);
    if (!view) {
        throw new Error('Missing site page');
    }
    return view.id;
}

function sitePage(app: ElectronApplication, prefix: string) {
    return app.evaluate(({ BrowserWindow, WebContentsView }, target) => {
        const views =
            BrowserWindow.getAllWindows()[0]?.contentView.children.filter(
                (child) =>
                    child instanceof WebContentsView &&
                    child.getVisible() &&
                    child.webContents.getURL().startsWith(target)
            ) ?? [];
        const view = views[0];
        if (views.length !== 1 || !(view instanceof WebContentsView)) {
            return null;
        }
        return {
            id: view.webContents.id,
            loading: view.webContents.isLoading(),
            title: view.webContents.getTitle(),
        };
    }, prefix);
}

function act(app: ElectronApplication, viewId: number, script: string) {
    return app.evaluate(
        async ({ webContents }, { code, target }) => {
            const contents = webContents.fromId(target);
            if (!contents) {
                throw new Error('Missing site page');
            }
            const done: unknown = await contents.executeJavaScript(`${code}; true`);
            if (done !== true) {
                throw new Error('Page action failed');
            }
        },
        { code: script, target: viewId }
    );
}

function jars(app: ElectronApplication, viewId: number) {
    return app.evaluate(
        async ({ app: electronApp, BrowserWindow, webContents }, { name, target }) => {
            const site = webContents.fromId(target);
            const shell = BrowserWindow.getAllWindows()[0]?.webContents;
            if (!(site && shell)) {
                throw new Error('Missing browser sessions');
            }
            const siteCookies = await site.session.cookies.get({});
            const hausCookies = await shell.session.cookies.get({ name });
            return {
                hausJarSiteCookies: hausCookies.length,
                httpOnly: siteCookies.every((item) => item.httpOnly === true),
                persistent: site.session.isPersistent(),
                profile:
                    site.session.storagePath?.startsWith(electronApp.getPath('userData')) ?? false,
                separateStore: site.session !== shell.session,
                siteCookies: siteCookies.map((item) => item.name),
            };
        },
        { name: cookie, target: viewId }
    );
}
