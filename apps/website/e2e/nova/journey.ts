import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { _electron, expect, type Page, type ElectronApplication, test } from '@playwright/test';
import electronPath from 'electron';
import { createAppTestFixture } from '../support/app-session.ts';
import { assertOpaqueId, createClient, runPsql } from '../support/server.ts';
import { galleryReviewFingerprint } from './gallery-fingerprint.ts';

const website = fileURLToPath(new URL('../../', import.meta.url));
const build = join(website, '../nova/.build');
const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: website, encoding: 'utf8' }).trim();

function verifyCheckout(revision: string, dirty: boolean) {
    if (revision !== git('rev-parse', 'HEAD') || (!dirty && git('status', '--porcelain'))) {
        throw new Error('The checkout changed during comparison. Run a fresh comparison.');
    }
}

function novaBuild(foreground: boolean) {
    const bundle = join(build, foreground ? 'Haus Nova.app' : 'Nova Comparison.app', 'Contents');
    return createHash('sha256')
        .update(readFileSync(join(bundle, 'MacOS/Nova')))
        .update(readFileSync(join(bundle, 'Resources/kit.metallib')))
        .digest('hex');
}

export interface Run {
    output: string;
    port: string;
    foreground: boolean;
}
type ElectronStep<T> = (page: Page, app: ElectronApplication) => Promise<T>;
interface Journey extends Run {
    electron: <T>(step: ElectronStep<T>) => Promise<T>;
}

type ShellStep = 'commands' | 'home' | 'panes' | 'sidebar' | 'tabs' | 'windows';

export function parity(
    journey:
        | 'chat.project'
        | 'chat.dm'
        | 'chat.search'
        | 'chat.realtime'
        | 'rich.references'
        | 'agent.profile'
        | 'gallery.review'
        | 'chat.all'
        | 'chat.composer'
        | 'chat.history'
        | 'chat.engagements'
        | 'chat.reactions'
        | 'chat.replies'
        | 'chat.attachments'
        | `shell.${ShellStep}`,
    compare: (run: Journey) => Promise<object>
) {
    test(journey, async ({ baseURL, headless }) => {
        const foreground = journey === 'shell.tabs' || journey === 'shell.sidebar';
        if (foreground && headless) {
            throw new Error(
                `Use ./nova.sh compare ${journey} --foreground to opt into desktop input`
            );
        }
        test.setTimeout(150_000);
        const { HAUS_E2E_RUN_ID: runId, HAUS_SERVER_PORT: port } = process.env;
        if (
            !(
                runId &&
                port &&
                baseURL &&
                process.env.HAUS_DEV_STACK === '1' &&
                process.env.NODE_ENV === 'test'
            )
        ) {
            throw new Error('Run with the isolated Haus E2E harness and HAUS_DEV_STACK=1');
        }
        const output = join(build, 'parity', runId);
        mkdirSync(join(build, 'parity'), { recursive: true });
        mkdirSync(output);
        console.log('Parity evidence', output);
        const report = (result: object) =>
            writeFileSync(
                join(output, 'result.json'),
                JSON.stringify({ journey, runId, foreground, ...result }, null, 2)
            );
        report({ status: 'incomplete' });
        try {
            const revision = git('rev-parse', 'HEAD');
            const dirty = Boolean(git('status', '--porcelain'));
            const nativeBuild = journey === 'gallery.review' ? undefined : novaBuild(foreground);
            const sourceFingerprint =
                journey === 'gallery.review'
                    ? galleryReviewFingerprint(undefined, true)
                    : undefined;
            const result = await compare({
                output,
                port,
                foreground,
                electron: (step) => withElectron(baseURL, runId, output, foreground, step),
            });
            if (nativeBuild && nativeBuild !== novaBuild(foreground)) {
                throw new Error('Nova was rebuilt during comparison. Run a fresh comparison.');
            }
            verifyCheckout(revision, dirty);
            if (
                sourceFingerprint &&
                sourceFingerprint !== galleryReviewFingerprint(undefined, true)
            ) {
                throw new Error(
                    'Gallery review sources changed during capture. Run a fresh paired review.'
                );
            }
            report({
                ...result,
                revision,
                dirty,
                nativeBuild,
                status: journey === 'gallery.review' ? 'captured' : 'passed',
                ...(sourceFingerprint && { sourceFingerprint }),
            });
        } catch (error) {
            report({ status: 'failed', error: String(error) });
            throw error;
        }
        if (journey === 'gallery.review') {
            execFileSync(
                'bun',
                [
                    join(website, '../../experiments/haus-metal/catalog/generate.ts'),
                    '--proof',
                    join(output, 'result.json'),
                ],
                { stdio: 'inherit' }
            );
        }
    });
}

async function withElectron<T>(
    baseURL: string,
    runId: string,
    output: string,
    foreground: boolean,
    compare: ElectronStep<T>
) {
    const stackId = `nova-${runId}`;
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
        if (value !== undefined && key !== 'HAUS_WEBSITE_PORT') {
            env[key] = value;
        }
    }
    const app = await _electron.launch({
        args: [
            '--disable-http-cache',
            '--force-color-profile=srgb',
            foreground ? 'electron/main.cjs' : 'e2e/nova/background.cjs',
        ],
        cwd: website,
        env: { ...env, HAUS_DEV_STACK_ID: stackId, HAUS_ELECTRON_DEV_URL: baseURL },
        executablePath: String(electronPath),
    });

    let profile: string | undefined;
    try {
        const page = await app.firstWindow();
        profile = await app.evaluate(({ app }) => app.getPath('userData'));
        expect(basename(profile)).toBe(stackId);
        const background = async () => {
            if (foreground) {
                return;
            }
            const hidden = await app.evaluate(({ BrowserWindow }) =>
                BrowserWindow.getAllWindows().every(
                    (win) => !(win.isVisible() || win.isFocused() || win.isFocusable())
                )
            );
            expect(hidden, 'Comparison windows must stay hidden and unfocusable').toBe(true);
        };
        await background();
        await page
            .getByRole('navigation', { name: 'Tabs', exact: true })
            .waitFor({ timeout: 60_000 });
        const checked = await compare(page, app);
        await background();
        await page.screenshot({ path: join(output, 'electron.png') });
        return checked;
    } catch (error) {
        const [page] = app.windows();
        if (page && !page.isClosed()) {
            await page.screenshot({ path: join(output, 'electron-failed.png') });
        }
        throw error;
    } finally {
        await app.close();
        if (profile?.endsWith(`/Haus Dev/${stackId}`)) {
            await promisify(execFile)('/usr/bin/trash', [profile]);
        }
    }
}

export function nova(
    run: Run,
    step: NovaChatStep | ShellStep | 'send' | 'read' | 'restore' | 'relaunch' | 'restore-panes',
    draft: string,
    incoming: string,
    signal: AbortSignal
) {
    return promisify(execFile)(
        join(
            build,
            run.foreground ? 'Haus Nova.app' : 'Nova Comparison.app',
            'Contents/MacOS/Nova'
        ),
        [
            '--parity',
            step,
            run.port,
            draft,
            incoming,
            run.output,
            ...(run.foreground ? ['--foreground'] : []),
        ],
        { timeout: 30_000, signal }
    );
}

export type NovaChatStep =
    | 'project'
    | 'dm'
    | 'search'
    | 'realtime'
    | 'references'
    | 'profile'
    | 'composer'
    | 'composer-recovery'
    | 'history'
    | 'engagements'
    | 'reactions'
    | 'reaction-restore'
    | 'reaction-removed'
    | 'reply-send'
    | 'reply-restore'
    | 'attachments-send'
    | 'attachments-restore';

export async function setupPeer() {
    const peer = await createAppTestFixture('peer');
    const sql = (query: string) => runPsql(peer.databaseUrl, query);
    const [chatId, serverId, owner] = sql(`select c.id,c.server_id,u.id from chats c
        join server_memberships m on m.server_id=c.server_id
        join users u on u.id=m.user_id where c.is_all and u.auth_subject='dev:haus:owner'`).split(
        '|'
    );
    assertOpaqueId(chatId);
    assertOpaqueId(serverId);
    assertOpaqueId(owner);
    assertOpaqueId(peer.userId);
    sql(`insert into server_memberships(id,server_id,user_id,role)
        values('mem_nova_peer','${serverId}','${peer.userId}','member');
        insert into channel_participants(server_id,chat_id,user_id)
        values('${serverId}','${chatId}','${peer.userId}')`);
    const cursor = () =>
        Number(
            sql(
                `select sequence from chat_reads where chat_id='${chatId}' and reader_user_id='${owner}'`
            )
        );
    const tip = () => Number(sql(`select last_message_sequence from chats where id='${chatId}'`));
    const client = createClient(peer.accessToken);
    const send = async (content: string) => {
        const { message } = await client.chat.send.mutate({
            serverId,
            chatId,
            content,
            nonce: randomUUID(),
        });
        expect(message.chatId).toBe(chatId);
        expect(message.content).toBe(content);
        return message;
    };
    return {
        chatId,
        client,
        cursor,
        databaseUrl: peer.databaseUrl,
        owner,
        peerId: peer.userId,
        send,
        serverId,
        sql,
        tip,
    };
}
