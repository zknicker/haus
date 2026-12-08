import { expect, test } from 'bun:test';
import { libraryTrail } from './library-trail.ts';
import { libraryDragType } from './use-library-drop.ts';

const view = (folder: string) => ({ creator: null, folder, kind: 'all' as const });
const agentName = (handle: string) => (handle === 'tiny' ? 'Tiny' : undefined);

function trackingDrag() {
    const moved: string[] = [];
    return {
        drag: {
            canMoveInto: (folder: string) => folder !== '',
            moveInto: (folder: string) => {
                moved.push(folder);
            },
        },
        moved,
    };
}

test('an Agent folder trails Drive › Captains, with every linked crumb a drop target', () => {
    const { drag, moved } = trackingDrag();
    expect(libraryTrail('dev', view(''), drag, agentName)).toEqual([]);
    const crumbs = libraryTrail('dev', view('agents/tiny'), drag, agentName);
    expect(crumbs.map((crumb) => crumb.label)).toEqual(['Drive', 'Captains']);
    expect(crumbs.map((crumb) => crumb.href)).toEqual([
        '/s/dev/artifacts',
        '/s/dev/artifacts?folder=agents',
    ]);
    const [drive, captains] = crumbs;
    expect(drive?.drop?.accepts([libraryDragType])).toBe(false);
    expect(captains?.drop?.accepts([libraryDragType])).toBe(true);
    expect(captains?.drop?.accepts(['Files'])).toBe(false);
    captains?.drop?.onDrop();
    expect(moved).toEqual(['agents']);
});
