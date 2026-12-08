import { tabElement } from './tab-band-dom.ts';
import { isSettling } from './use-row-flip.ts';

const mirroredAttribute = 'data-drag-mirrored';
const mirroredStates = ['data-active', 'data-selected', 'data-dragging'] as const;

interface Mirror {
    copy: HTMLElement;
    held: boolean;
    source: HTMLElement;
}

export function createTabDragLayer(deps: {
    band: () => HTMLElement | null;
    layer: () => HTMLElement | null;
}) {
    const mirrors = new Map<string, Mirror>();
    let frame = 0;

    const sync = () => {
        const band = deps.band();
        const layer = deps.layer();
        for (const [tabId, mirror] of mirrors) {
            const source = band ? tabElement(band, tabId) : null;
            const drawn =
                source && (mirror.held || source.dataset.dragging === 'true' || isSettling(source));
            if (!(layer && drawn)) {
                release(tabId, mirror);
                continue;
            }
            place(layer, mirror, source);
        }
        if (mirrors.size > 0 && frame === 0) {
            frame = requestAnimationFrame(() => {
                frame = 0;
                sync();
            });
        }
    };

    const release = (tabId: string, mirror: Mirror) => {
        mirror.copy.remove();
        mirror.source.removeAttribute(mirroredAttribute);
        mirrors.delete(tabId);
    };

    return {
        draw(tabIds: readonly string[], offset: number): number | null {
            const band = deps.band();
            let width: number | null = null;
            for (const mirror of mirrors.values()) {
                mirror.held = false;
            }
            for (const tabId of tabIds) {
                const source = band ? tabElement(band, tabId) : null;
                if (!source) {
                    continue;
                }
                source.style.transform = `translateX(${offset}px)`;
                width = source.offsetWidth;
                const mirror = mirrors.get(tabId);
                if (mirror) {
                    mirror.held = true;
                } else {
                    mirrors.set(tabId, { copy: copyOf(source), held: true, source });
                }
            }
            sync();
            return width;
        },
        letGo() {
            for (const mirror of mirrors.values()) {
                mirror.held = false;
            }
            sync();
        },
    };
}

function place(layer: HTMLElement, mirror: Mirror, source: HTMLElement) {
    if (mirror.source !== source) {
        mirror.source.removeAttribute(mirroredAttribute);
        mirror.copy.remove();
        mirror.copy = copyOf(source);
        mirror.source = source;
    }
    const { copy } = mirror;
    if (!copy.isConnected) {
        layer.append(copy);
    }
    source.setAttribute(mirroredAttribute, '');
    for (const name of mirroredStates) {
        const value = source.getAttribute(name);
        if (value === null) {
            copy.removeAttribute(name);
        } else {
            copy.setAttribute(name, value);
        }
    }
    const box = source.getBoundingClientRect();
    const origin = layer.getBoundingClientRect();
    copy.style.width = `${box.width}px`;
    copy.style.height = `${box.height}px`;
    copy.style.minWidth = '0';
    copy.style.translate = 'none';
    copy.style.transform = `translate(${box.left - origin.left}px, ${box.top - origin.top}px)`;
}

function copyOf(source: HTMLElement): HTMLElement {
    const copy = source.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll('[id]')]) {
        element.removeAttribute('id');
    }
    copy.removeAttribute('data-tab-id');
    copy.removeAttribute(mirroredAttribute);
    copy.setAttribute('aria-hidden', 'true');
    copy.inert = true;
    return copy;
}
