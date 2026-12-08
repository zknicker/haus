import { expect, test } from 'bun:test';
import {
    closedTooltipGroup,
    placeTooltipGroup,
    reduceTooltipGroup,
    type TooltipGroupEntry,
    type TooltipGroupEvent,
    type TooltipGroupState,
} from './tooltip-group-model.ts';

function entry(id: string, content = id) {
    return {
        close: () => undefined,
        content,
        id,
        triggerRef: { current: null },
    } satisfies TooltipGroupEntry;
}

function run(events: TooltipGroupEvent[], from: TooltipGroupState = closedTooltipGroup) {
    return events.reduce(reduceTooltipGroup, from);
}

const show = (id: string, reducedMotion = false) =>
    ({ entry: entry(id), reducedMotion, type: 'show' }) satisfies TooltipGroupEvent;
const hide = (id: string, reducedMotion = false) =>
    ({ id, reducedMotion, type: 'hide' }) satisfies TooltipGroupEvent;

test('the first open in a group animates in', () => {
    expect(run([show('issues')])).toMatchObject({
        current: { id: 'issues' },
        motion: 'enter',
        phase: 'open',
        previous: null,
    });
});

test('a neighbour takes over the open tooltip and glides from the previous label', () => {
    const state = run([show('issues'), hide('issues'), show('tasks')]);
    expect(state).toMatchObject({
        current: { id: 'tasks' },
        motion: 'move',
        phase: 'open',
        previous: { id: 'issues' },
        serial: 1,
    });
});

test('the swap is the same whichever trigger reports first', () => {
    expect(run([show('issues'), show('tasks'), hide('issues')])).toMatchObject({
        current: { id: 'tasks' },
        motion: 'move',
        phase: 'open',
    });
});

test('a neighbour picks up a tooltip that is still fading out', () => {
    const closing = run([show('issues'), hide('issues')]);
    expect(closing).toMatchObject({ phase: 'closing' });
    expect(reduceTooltipGroup(closing, show('tasks'))).toMatchObject({
        current: { id: 'tasks' },
        motion: 'move',
        phase: 'open',
    });
});

test('leaving the group fades the tooltip out, then closes it', () => {
    const closing = run([show('issues'), hide('issues')]);
    expect(closing).toMatchObject({ current: { id: 'issues' }, phase: 'closing' });
    expect(reduceTooltipGroup(closing, { type: 'exited' })).toEqual(closedTooltipGroup);
});

test('the label stays rendered through its whole exit and only an exit end removes it', () => {
    const closing = run([show('settings'), hide('settings')]);
    expect(reduceTooltipGroup(closing, hide('settings'))).toBe(closing);
    expect(run([{ type: 'exited' }, { type: 'exited' }], closing)).toEqual(closedTooltipGroup);
});

test('a late exit end from an earlier close leaves a reopened tooltip open', () => {
    const reopened = run([show('settings'), hide('settings'), show('account')]);
    expect(reduceTooltipGroup(reopened, { type: 'exited' })).toBe(reopened);
});

test('an open after the close starts a fresh entrance rather than a glide', () => {
    expect(run([show('issues'), hide('issues'), { type: 'exited' }, show('tasks')])).toMatchObject({
        current: { id: 'tasks' },
        motion: 'enter',
        previous: null,
    });
});

test('groups keep separate state, so a tooltip never glides across groups', () => {
    const rail = run([show('issues'), hide('issues')]);
    const titleBar = run([show('back')]);
    expect(rail).toMatchObject({ current: { id: 'issues' }, phase: 'closing' });
    expect(titleBar).toMatchObject({ current: { id: 'back' }, motion: 'enter', previous: null });
});

test('the open trigger can change its label without a glide', () => {
    const state = run([
        show('copy'),
        { entry: entry('copy', 'Copied'), reducedMotion: false, type: 'show' },
    ]);
    expect(state).toMatchObject({ current: { content: 'Copied' }, motion: 'enter', serial: 0 });
});

test('reduced motion swaps in place and closes without an exit', () => {
    const swapped = run([show('issues', true), show('tasks', true)]);
    expect(swapped).toMatchObject({ current: { id: 'tasks' }, motion: 'swap', previous: null });
    expect(reduceTooltipGroup(swapped, hide('tasks', true))).toEqual(closedTooltipGroup);
});

const viewport = { height: 800, width: 1200 };

test('places a rail label to the right of its trigger, centred on it', () => {
    expect(
        placeTooltipGroup({
            offset: 3,
            placement: 'right',
            size: { height: 28, width: 70 },
            trigger: { bottom: 132, left: 8, right: 40, top: 100 },
            viewport,
        })
    ).toEqual({
        anchor: { x: 0, y: 14 },
        height: 28,
        placement: 'right',
        width: 70,
        x: 43,
        y: 102,
    });
});

test('flips a top label below a trigger at the top edge', () => {
    expect(
        placeTooltipGroup({
            offset: 3,
            placement: 'top',
            size: { height: 28, width: 60 },
            trigger: { bottom: 30, left: 100, right: 130, top: 4 },
            viewport,
        })
    ).toMatchObject({ placement: 'bottom', x: 85, y: 33 });
});

test('keeps a label inside the viewport and still anchors it on the trigger', () => {
    expect(
        placeTooltipGroup({
            offset: 3,
            placement: 'bottom',
            size: { height: 28, width: 80 },
            trigger: { bottom: 30, left: 0, right: 20, top: 4 },
            viewport,
        })
    ).toMatchObject({ anchor: { x: 2, y: 0 }, x: 8, y: 33 });
});
