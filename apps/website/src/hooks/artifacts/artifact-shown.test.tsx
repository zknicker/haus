import { expect, test } from 'bun:test';
import { installNotices, shownNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { driveFile, mountDrive } from './artifact-shown.fixture.ts';

installRealtimeTestDom();
installNotices();

test('a moved file shows in its new folder at once, and every count follows it', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-b');

    expect(drive.files('shelf-a')).toEqual(['banana.md']);
    expect(drive.files('shelf-b')).toEqual(['apple.md', 'yak.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 1, size: 20 });
    expect(drive.total('shelf-b')).toEqual({ files: 2, size: 40 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 2 });
    expect(drive.total('')).toEqual({ files: 3, size: 60 });

    await drive.save({ from: 'shelf-a/apple.md', to: 'shelf-b/apple.md' });
    expect(drive.files('shelf-b')).toEqual(['apple.md', 'yak.md']);
    expect(drive.total('shelf-b')).toEqual({ files: 2, size: 40 });
    await drive.unmount();
});

test('a refused move puts the file and both counts back', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-b');
    await drive.refuse();
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    expect(drive.files('shelf-b')).toEqual(['yak.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 2, size: 30 });
    expect(drive.total('shelf-b')).toEqual({ files: 1, size: 30 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 2, 'shelf-b': 1 });
    await drive.unmount();
});

test('a folder opened mid-move lists the file it is about to hold', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-c');
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 1, 'shelf-c': 1 });
    await drive.land({ prefix: 'shelf-c' }, []);
    expect(drive.files('shelf-c')).toEqual(['apple.md']);
    expect(drive.total('shelf-c')).toEqual({ files: 1, size: 10 });
    await drive.unmount();
});

test('the last file out takes its folder with it', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-b/yak.md', '');
    expect(drive.folders('')).toEqual({ 'shelf-a': 2 });
    expect(drive.files('')).toEqual(['yak.md']);
    expect(drive.total('')).toEqual({ files: 3, size: 60 });
    await drive.unmount();
});

test('a file moved into a folder joins the list of everything under it', async () => {
    const drive = await mountDrive();
    await drive.land({ prefix: 'shelf-b', recursive: true }, [driveFile('shelf-b/yak.md', 30)]);
    await drive.move('shelf-a/apple.md', 'shelf-b');
    expect(drive.files('shelf-b', { recursive: true })).toEqual(['apple.md', 'yak.md']);
    expect(drive.total('shelf-b', { recursive: true })).toEqual({ files: 2, size: 40 });
    await drive.unmount();
});

test('a deleted file leaves the count of every folder above it', async () => {
    const drive = await mountDrive();
    await drive.remove('shelf-a/apple.md');
    expect(drive.files('shelf-a')).toEqual(['banana.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 1, size: 20 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 1 });
    expect(drive.total('')).toEqual({ files: 2, size: 50 });
    await drive.unmount();
});

test('a refused delete returns its file and says so in a notice', async () => {
    const drive = await mountDrive();
    await drive.remove('shelf-a/apple.md');
    await drive.remove('shelf-b/yak.md');
    await drive.refuse();
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    expect(drive.files('shelf-b')).toEqual([]);
    expect(shownNotices()).toEqual(['Not today.']);
    await drive.unmount();
});

test('a paged folder counts a file that belongs past its loaded pages without showing it', async () => {
    const drive = await mountDrive();
    await drive.land({ order: 'name', prefix: 'shelf-b' }, [driveFile('shelf-b/aa.md', 5)], 1);
    await drive.move('shelf-a/banana.md', 'shelf-b');
    expect(drive.files('shelf-b', { order: 'name' })).toEqual(['aa.md']);
    expect(drive.total('shelf-b', { order: 'name' })).toEqual({ files: 2, size: 25 });
    await drive.unmount();
});

test('a filtered folder never gains a file it cannot check', async () => {
    const drive = await mountDrive();
    await drive.land({ kind: 'images', prefix: 'shelf-b' }, []);
    await drive.move('shelf-a/apple.md', 'shelf-b');
    expect(drive.files('shelf-b', { kind: 'images' })).toEqual([]);
    await drive.unmount();
});
