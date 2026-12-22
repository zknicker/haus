import { expect, test } from 'bun:test';
import { installNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { driveFile, mountDrive } from './artifact-shown.fixture.ts';

installRealtimeTestDom();
installNotices();

test('a renamed folder keeps its files on screen under the new name', async () => {
    const drive = await mountDrive();
    await drive.rename('shelf-a', 'shelf-z');
    expect(drive.folders('')).toEqual({ 'shelf-b': 1, 'shelf-z': 2 });
    expect(drive.files('shelf-z')).toEqual(['apple.md', 'banana.md']);
    expect(drive.total('shelf-z')).toEqual({ files: 2, size: 30 });

    await drive.refuse();
    expect(drive.folders('')).toEqual({ 'shelf-a': 2, 'shelf-b': 1 });
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    await drive.unmount();
});

test('a filtered view of a renamed folder keeps its files under the new name', async () => {
    const drive = await mountDrive();
    await drive.land({ kind: 'images', prefix: 'shelf-a' }, [driveFile('shelf-a/cat.png', 10)]);
    await drive.rename('shelf-a', 'shelf-z');
    expect(drive.files('shelf-z', { kind: 'images' })).toEqual(['cat.png']);
    expect(drive.files('shelf-z')).toEqual(['apple.md', 'banana.md']);
    await drive.unmount();
});

test('a search inside a renamed folder is left for the Server to answer', async () => {
    const drive = await mountDrive();
    const search = { query: 'shelf-a', recursive: true };
    await drive.land({ prefix: 'shelf-a', ...search }, [driveFile('shelf-a/apple.md', 10)]);
    await drive.rename('shelf-a', 'shelf-z');
    expect(drive.isLoaded('shelf-z', search)).toBe(false);
    await drive.unmount();
});

test('a rename that only changes letter case keeps every view of the folder filled', async () => {
    const drive = await mountDrive();
    await drive.land({ prefix: 'shelf-a', recursive: true }, [driveFile('shelf-a/apple.md', 10)]);
    await drive.rename('shelf-a', 'Shelf-A');
    expect(drive.folders('')).toEqual({ 'Shelf-A': 2, 'shelf-b': 1 });
    expect(drive.files('Shelf-A')).toEqual(['apple.md', 'banana.md']);
    expect(drive.files('Shelf-A', { recursive: true })).toEqual(['apple.md']);
    await drive.unmount();
});

test('a refused rename onto an unopened folder leaves that folder for the Server to answer', async () => {
    const drive = await mountDrive();
    await drive.rename('shelf-a', 'shelf-z');
    await drive.refuse();
    expect(drive.isLoaded('shelf-z')).toBe(false);
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    await drive.unmount();
});

test('a folder moved into another shows its files there until the move is refused', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a', 'shelf-b');
    expect(drive.files('shelf-b/shelf-a')).toEqual(['apple.md', 'banana.md']);
    await drive.refuse();
    expect(drive.isLoaded('shelf-b/shelf-a')).toBe(false);
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    await drive.unmount();
});

test('a folder loaded after a refused rename keeps its files through the next move', async () => {
    const drive = await mountDrive();
    await drive.rename('shelf-a', 'shelf-z');
    await drive.rename('shelf-b', 'shelf-y');
    await drive.refuse();
    await drive.refuse();
    await drive.land({ prefix: 'shelf-z' }, [driveFile('shelf-z/zebra.md', 40)]);
    await drive.move('shelf-a/apple.md', 'shelf-b');
    expect(drive.files('shelf-z')).toEqual(['zebra.md']);
    await drive.unmount();
});
