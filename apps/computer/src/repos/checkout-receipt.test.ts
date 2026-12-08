import { describe, expect, test } from 'bun:test';
import { symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RepoCheckoutSession } from '@haus/api';
import {
    agentCheckoutText,
    checkoutAgentWorktree,
    removeAgentWorktrees,
} from './agent-worktrees.ts';
import { githubAppGit } from './github-git.ts';
import { git, registerRepoFixture } from './repo.fixture.ts';

const repos = registerRepoFixture();
const agentId = 'agt_task';
const task = { kind: 'task', shortId: 'k3mq7xta', title: 'Fix the login flow!' } as const;

function setup() {
    const fixture = repos();
    const folder = fixture.folder();
    const checkout = (session: RepoCheckoutSession = task, sessionGeneration = 1) =>
        checkoutAgentWorktree({
            agentId,
            dataRoot: fixture.dataRoot,
            folder,
            git: githubAppGit(fixture.dataRoot, 'srv_1', {
                access: 'write',
                invocationId: 'inv_checkout',
            }),
            ref: null,
            repository: 'acme/app',
            serverId: 'srv_1',
            session,
            sessionGeneration,
        });
    const path = join(fixture.dataRoot, 'servers', 'srv_1', 'worktrees', agentId, 'acme', 'app');
    const publish = async (name: string, text: string) => {
        await writeFile(join(folder, name), text);
        git(folder, 'add', name);
        git(folder, 'commit', '--quiet', '-m', `add ${name}`);
        git(folder, 'push', '--quiet', 'origin', 'main');
    };
    return { ...fixture, checkout, folder, path, publish };
}

describe('a Task checkout', () => {
    test('works on haus/<short-id>-<slug>, and keeps that branch when the title changes', async () => {
        const { checkout, dataRoot, folder, path } = setup();
        const first = await checkout();
        const renamed = { ...task, title: 'Something else entirely' };
        const again = await checkout(renamed);
        await removeAgentWorktrees({ agentId, dataRoot, serverId: 'srv_1' });
        const after = await checkout(renamed);

        expect(first.branch).toBe('haus/k3mq7xta-fix-the-login-flow');
        expect(again).toMatchObject({ branch: first.branch, reused: true });
        expect(after).toMatchObject({ branch: first.branch, reused: false });
        expect(git(folder, 'branch', '--list', 'haus/*')).toBe(`+ ${first.branch}`);
        expect(agentCheckoutText(first)).toBe(
            [
                `Made the worktree ${path} on haus/k3mq7xta-fix-the-login-flow, from origin/main.`,
                `Run \`cd ${path}\` to work there. Once nothing in it is uncommitted or unpushed, it goes when this Task is archived, or 7 days after its last use; what you pushed stays on GitHub.`,
            ].join('\n')
        );
    });
});

describe("a checkout's repo rules", () => {
    test("the first checkout in a session carries the repo's AGENTS.md, and a repeat says it came before", async () => {
        const { checkout, path, publish } = setup();
        await publish('CLAUDE.md', 'Claude rules.\n');
        await publish('AGENTS.md', 'Run bun test before you push.\n');
        const first = agentCheckoutText(await checkout());
        const repeat = agentCheckoutText(await checkout());
        const nextSession = agentCheckoutText(await checkout(task, 2));
        const file = join(path, 'AGENTS.md');

        expect(first).toEndWith(
            `\n\nThis repo's rules, from ${file}:\n\nRun bun test before you push.`
        );
        expect(repeat).toEndWith(
            `\n\nThis repo's rules in ${file} came with an earlier checkout in this session.`
        );
        expect(nextSession).toEndWith('Run bun test before you push.');
    });

    test('CLAUDE.md stands in when there is no AGENTS.md, and a long file is cut with a pointer', async () => {
        const { checkout, path, publish } = setup();
        await publish('CLAUDE.md', `${'x'.repeat(16_000)}tail\n`);
        const receipt = await checkout({ kind: 'captain' });
        const file = join(path, 'CLAUDE.md');

        expect(receipt.rules).toMatchObject({ cut: true, file, kind: 'new' });
        expect(agentCheckoutText(receipt)).toEndWith(
            `\n\n${'x'.repeat(16_000)}\n\n[Cut at 16,000 characters; read the rest in ${file}.]`
        );
    });

    test('a symlinked AGENTS.md is skipped, so a link out of the worktree never reaches the receipt', async () => {
        const { checkout, folder, path, publish } = setup();
        const secret = `${folder}-id_ed25519`;
        await writeFile(secret, 'PRIVATE KEY\n');
        await symlink(secret, join(folder, 'AGENTS.md'));
        git(folder, 'add', 'AGENTS.md');
        await publish('CLAUDE.md', 'Claude rules.\n');
        const receipt = await checkout();

        expect(receipt.rules).toMatchObject({
            file: join(path, 'CLAUDE.md'),
            kind: 'new',
            text: 'Claude rules.',
        });
        expect(agentCheckoutText(receipt)).not.toContain('PRIVATE KEY');
    });
});
