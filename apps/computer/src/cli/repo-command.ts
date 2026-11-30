import { resolve } from 'node:path';
import {
    type ComputerCliRepoList,
    type ComputerRepoScan,
    computerCliRepoListSchema,
    computerCliRepoPaths,
    computerRemoveRepoFolderResultSchema,
    computerRepoScanSchema,
    computerReposFolderResultSchema,
    type ReposFolder,
    repoLinkOutcomeSchema,
} from '@haus/api';
import type { AttachmentRecord as Attachment } from '../attachment.ts';
import { resolveComputerLogin } from '../login.ts';
import { worktreesRoot } from '../repos/layout.ts';
import { inspectRepoFolder, prepareReposFolder, scanRepoCheckouts } from '../repos/repo-inspect.ts';
import { listWorktrees } from '../repos/worktree.ts';
import { readRepoCall, repoUsage } from './repo-call.ts';
import type { CliRenderer } from './render.ts';
import { postComputerRoute } from './server-request.ts';

export interface RepoCommandInput {
    dataRoot: string;
    listAttachments(): Promise<Attachment[]>;
    print(line: string): void;
    render: CliRenderer;
}

export const repoFolderDisclosure =
    'Captains and Tasks work in git worktrees of this folder and share its `.git`. A Task can change its branches, including `main`, and its hooks and config.';

export async function runRepoCommand(args: readonly string[], input: RepoCommandInput) {
    const call = readRepoCall(args);
    const attachment = pickAttachment(await input.listAttachments(), call.slug);
    const session = await resolveComputerLogin({
        allowLogin: false,
        dataRoot: input.dataRoot,
        serverOrigin: attachment.serverOrigin,
    });
    const scope = { accessToken: session.accessToken, computerId: attachment.computerId };
    const post = (path: string, body: object) =>
        postComputerRoute<unknown>(path, { ...scope, ...body }, attachment.serverOrigin);
    const { print, render } = input;
    switch (call.kind) {
        case 'add': {
            const folder = await inspectRepoFolder(resolve(call.path));
            const outcome = repoLinkOutcomeSchema.parse(
                await post(computerCliRepoPaths.add, folder)
            );
            if (outcome.status === 'refused') {
                throw new Error(outcome.message);
            }
            const verb = outcome.status === 'linked' ? 'Linked' : 'Already had';
            print(render.ok(`${verb} ${outcome.path} as the folder for ${outcome.repository}.`));
            if (outcome.status === 'linked' && outcome.addedToServer) {
                print(render.hint(`Added ${outcome.repository} to the Server's repos.`));
            }
            print(render.hint(repoFolderDisclosure));
            return;
        }
        case 'scan': {
            const found = await scanRepoCheckouts(resolve(call.path));
            const scan = computerRepoScanSchema.parse(await post(computerCliRepoPaths.scan, found));
            printScan(input, scan);
            return;
        }
        case 'folder': {
            const prepared =
                call.path === null
                    ? null
                    : await prepareReposFolder(resolve(call.path), {
                          dataRoot: input.dataRoot,
                          serverId: attachment.serverId,
                      });
            const body = { path: prepared && !prepared.isDefault ? prepared.path : null };
            const set = computerReposFolderResultSchema.parse(
                await post(computerCliRepoPaths.folder, body)
            );
            print(render.ok(`Haus now clones repos into ${reposFolderText(set.reposFolder)}.`));
            print(render.hint('Existing clones stay where they are.'));
            return;
        }
        case 'show-folder': {
            const listed = computerCliRepoListSchema.parse(
                await post(computerCliRepoPaths.list, {})
            );
            print(`Repos folder: ${reposFolderText(listed.reposFolder)}`);
            return;
        }
        case 'remove': {
            const body = { repository: call.repository };
            const removed = computerRemoveRepoFolderResultSchema.parse(
                await post(computerCliRepoPaths.remove, body)
            );
            print(
                removed.removed
                    ? render.ok(`Removed this Computer's folder for ${call.repository}.`)
                    : render.warn(`This Computer has no folder for ${call.repository}.`)
            );
            return;
        }
        case 'list': {
            const listed = computerCliRepoListSchema.parse(
                await post(computerCliRepoPaths.list, {})
            );
            const root = worktreesRoot(input.dataRoot, attachment.serverId);
            printList(
                input,
                listed,
                (await listWorktrees(root)).map((found) => found.path)
            );
            return;
        }
        default: {
            const exhaustive: never = call;
            return exhaustive;
        }
    }
}

function printScan(input: RepoCommandInput, scan: ComputerRepoScan) {
    const { print, render } = input;
    if (scan.checkouts.length === 0) {
        print(`No GitHub checkouts at ${scan.path} or in its child folders.`);
        return;
    }
    print(render.heading(`GitHub checkouts at ${scan.path}`));
    const width = Math.max(...scan.checkouts.map((checkout) => checkout.repository.length));
    for (const checkout of scan.checkouts) {
        print(
            `  ${checkout.repository.padEnd(width + 2)}${checkout.path}  ${render.hint(standingOf(checkout))}`
        );
    }
    print('');
    print(render.hint('Link one with haus-computer repo add <path>.'));
}

function standingOf(checkout: ComputerRepoScan['checkouts'][number]) {
    if (checkout.deviceFolder?.path === checkout.path) {
        return 'linked here';
    }
    if (checkout.deviceFolder) {
        return `this Computer uses ${checkout.deviceFolder.path}`;
    }
    return checkout.onServer ? 'on the Server' : 'not on the Server';
}

function printList(input: RepoCommandInput, listed: ComputerCliRepoList, worktrees: string[]) {
    const { print, render } = input;
    print(`Repos folder: ${reposFolderText(listed.reposFolder)}`);
    print('');
    if (listed.folders.length === 0) {
        print(
            `${listed.computerName} has no repo folders yet. A checkout clones the repo it needs, or link yours with haus-computer repo add <path>.`
        );
    } else {
        print(render.heading(`Repo folders on ${listed.computerName}`));
        const width = Math.max(...listed.folders.map((folder) => folder.repository.length));
        for (const folder of listed.folders) {
            const by =
                folder.kind === 'linked' ? `linked by ${folder.addedBy.name}` : 'Haus clone';
            print(`  ${folder.repository.padEnd(width + 2)}${folder.path}  ${render.hint(by)}`);
        }
    }
    if (worktrees.length > 0) {
        print('');
        print(render.heading('Haus worktrees here'));
        for (const path of worktrees) {
            print(`  ${path}`);
        }
    }
}

function reposFolderText(folder: ReposFolder) {
    if (folder.kind === 'chosen') {
        return folder.path;
    }
    return folder.path ? `${folder.path} (default)` : 'the default folder';
}

function pickAttachment(attachments: readonly Attachment[], slug: string | undefined) {
    if (slug !== undefined) {
        const found = attachments.find((attachment) => attachment.slug === slug);
        if (!found) {
            throw new Error(`This Haus Computer is not attached to /${slug}.`);
        }
        return found;
    }
    const [only, ...others] = attachments;
    if (!only) {
        throw new Error(
            'This Haus Computer is not attached to a Server. Run haus-computer setup /server-slug first.'
        );
    }
    if (others.length > 0) {
        throw new Error(`This Computer is attached to more than one Server. ${repoUsage}`);
    }
    return only;
}
