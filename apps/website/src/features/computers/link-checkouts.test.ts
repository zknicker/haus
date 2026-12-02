import { expect, test } from 'bun:test';
import type { ComputerRepoScan, RepoScanCheckout } from '@haus/api';
import {
    checkoutLink,
    checkoutFolderName,
    checkoutLinkText,
    linkCheckouts,
    startLinkCheckouts,
} from './link-checkouts.ts';

const fresh: RepoScanCheckout = {
    deviceFolder: null,
    onServer: true,
    path: '/code/haus',
    repository: 'zknicker/haus',
};
const unlisted: RepoScanCheckout = {
    deviceFolder: null,
    onServer: false,
    path: '/code/side',
    repository: 'zknicker/side',
};
const linked: RepoScanCheckout = {
    deviceFolder: { kind: 'linked', path: '/code/site' },
    onServer: true,
    path: '/code/site',
    repository: 'zknicker/site',
};
const cloned: RepoScanCheckout = {
    deviceFolder: { kind: 'haus-clone', path: '/data/repos/zknicker/tools' },
    onServer: true,
    path: '/code/tools',
    repository: 'zknicker/tools',
};
const scan: ComputerRepoScan = { checkouts: [fresh, unlisted, linked, cloned], path: '/code' };

test('choose, scan, pick, link, and see what each path did', () => {
    const chosen = linkCheckouts(startLinkCheckouts, { path: '/code', type: 'change' });
    const scanning = linkCheckouts(chosen, { type: 'scan' });
    expect(scanning).toEqual({ kind: 'scanning', path: '/code' });
    const results = linkCheckouts(scanning, { canAddToServer: false, scan, type: 'scanned' });
    expect(results).toEqual({ kind: 'results', scan, selected: ['/code/haus'] });
    const linking = linkCheckouts(results, { type: 'link' });
    expect(linking).toEqual({ kind: 'linking', scan, selected: ['/code/haus'] });
    const outcomes = [
        { addedToServer: false, path: '/code/haus', repository: 'zknicker/haus', status: 'linked' },
    ] as const;
    expect(linkCheckouts(linking, { outcomes, type: 'linked' })).toEqual({
        kind: 'linked',
        outcomes,
    });
});

test('a checkout that would add its repo to Haus starts unticked, and an Owner or Admin can tick it', () => {
    const scanning = linkCheckouts(
        linkCheckouts(startLinkCheckouts, { path: '/code', type: 'change' }),
        { type: 'scan' }
    );
    const results = linkCheckouts(scanning, { canAddToServer: true, scan, type: 'scanned' });
    expect(results).toEqual({ kind: 'results', scan, selected: ['/code/haus'] });
    expect(checkoutLink(unlisted, true)).toEqual({ kind: 'adds-to-server', selectable: true });
    const both = linkCheckouts(results, { selected: ['/code/haus', '/code/side'], type: 'select' });
    expect(linkCheckouts(both, { type: 'link' })).toEqual({
        kind: 'linking',
        scan,
        selected: ['/code/haus', '/code/side'],
    });
    const none = linkCheckouts(results, { selected: [], type: 'select' });
    expect(linkCheckouts(none, { type: 'link' })).toBe(none);
});

test('a relative path is refused before scanning', () => {
    const chosen = linkCheckouts(startLinkCheckouts, { path: 'code', type: 'change' });
    expect(linkCheckouts(chosen, { type: 'scan' })).toEqual({
        invalid: 'Enter the folder’s full path, starting with /.',
        kind: 'choose',
        path: 'code',
    });
});

test('a failed scan goes back to the path; a failed link back to the selection', () => {
    const scanning = linkCheckouts(
        linkCheckouts(startLinkCheckouts, { path: '/nope', type: 'change' }),
        { type: 'scan' }
    );
    const scanFailed = linkCheckouts(scanning, { message: 'No such folder', type: 'failed' });
    expect(scanFailed.kind).toBe('failed');
    expect(linkCheckouts(scanFailed, { type: 'back' })).toEqual({
        invalid: null,
        kind: 'choose',
        path: '/nope',
    });
    const linking = { kind: 'linking', scan, selected: ['/code/haus'] } as const;
    const linkFailed = linkCheckouts(linking, { message: 'Device went offline', type: 'failed' });
    expect(linkCheckouts(linkFailed, { type: 'back' })).toEqual({
        kind: 'results',
        scan,
        selected: ['/code/haus'],
    });
});

test('each checkout says why it cannot be linked', () => {
    expect(checkoutLinkText(checkoutLink(fresh, false))).toBeNull();
    expect(checkoutLinkText(checkoutLink(unlisted, true))).toBe('New to Haus');
    expect(checkoutLinkText(checkoutLink(unlisted, false))).toBe(
        'Not on this Server. An Owner or Admin adds it.'
    );
    expect(checkoutLinkText(checkoutLink(linked, false))).toBe('Already linked');
    expect(checkoutLinkText(checkoutLink(cloned, false))).toBe(
        'This device already has a Haus clone of it at /data/repos/zknicker/tools'
    );
});

test('a scanned checkout is named by its path inside the scanned folder', () => {
    expect(checkoutFolderName('/code/haus', '/code')).toBe('haus');
    expect(checkoutFolderName('/code/haus', '/code/')).toBe('haus');
    expect(checkoutFolderName('/code/haus', '/code/haus')).toBe('/code/haus');
    expect(checkoutFolderName('/elsewhere/haus', '/code')).toBe('/elsewhere/haus');
});
