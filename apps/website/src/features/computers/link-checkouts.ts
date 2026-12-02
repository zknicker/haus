import {
    type ComputerRepoScan,
    type RepoLinkOutcome,
    type RepoScanCheckout,
    repoFolderPathSchema,
} from '@haus/api';

export type LinkCheckouts =
    | { invalid: string | null; kind: 'choose'; path: string }
    | { kind: 'scanning'; path: string }
    | { kind: 'results'; scan: ComputerRepoScan; selected: readonly string[] }
    | { kind: 'linking'; scan: ComputerRepoScan; selected: readonly string[] }
    | { kind: 'linked'; outcomes: readonly RepoLinkOutcome[] }
    | {
          back: Extract<LinkCheckouts, { kind: 'choose' | 'results' }>;
          kind: 'failed';
          message: string;
      };

export type LinkCheckoutsEvent =
    | { path: string; type: 'change' }
    | { type: 'scan' }
    | { canAddToServer: boolean; scan: ComputerRepoScan; type: 'scanned' }
    | { selected: readonly string[]; type: 'select' }
    | { type: 'link' }
    | { outcomes: readonly RepoLinkOutcome[]; type: 'linked' }
    | { message: string; type: 'failed' }
    | { type: 'back' };

export const startLinkCheckouts: LinkCheckouts = { invalid: null, kind: 'choose', path: '' };

export function linkCheckouts(state: LinkCheckouts, event: LinkCheckoutsEvent) {
    switch (state.kind) {
        case 'choose':
            return fromChoose(state, event);
        case 'scanning':
            return fromScanning(state, event);
        case 'results':
            return fromResults(state, event);
        case 'linking':
            return fromLinking(state, event);
        case 'failed':
            return event.type === 'back' ? state.back : state;
        case 'linked':
            return state;
    }
}

function fromChoose(state: Extract<LinkCheckouts, { kind: 'choose' }>, event: LinkCheckoutsEvent) {
    let next: LinkCheckouts = state;
    if (event.type === 'change') {
        next = { invalid: null, kind: 'choose', path: event.path };
    }
    if (event.type === 'scan') {
        const parsed = repoFolderPathSchema.safeParse(state.path);
        next = parsed.success
            ? { kind: 'scanning', path: parsed.data }
            : { ...state, invalid: 'Enter the folder’s full path, starting with /.' };
    }
    return next;
}

function fromScanning(
    state: Extract<LinkCheckouts, { kind: 'scanning' }>,
    event: LinkCheckoutsEvent
) {
    let next: LinkCheckouts = state;
    if (event.type === 'scanned') {
        const selected = event.scan.checkouts
            .filter((checkout) => checkoutLink(checkout, event.canAddToServer).kind === 'linkable')
            .map((checkout) => checkout.path);
        next = { kind: 'results', scan: event.scan, selected };
    }
    if (event.type === 'failed') {
        next = {
            back: { invalid: null, kind: 'choose', path: state.path },
            kind: 'failed',
            message: event.message,
        };
    }
    return next;
}

function fromResults(
    state: Extract<LinkCheckouts, { kind: 'results' }>,
    event: LinkCheckoutsEvent
) {
    let next: LinkCheckouts = state;
    if (event.type === 'select') {
        next = { ...state, selected: event.selected };
    }
    if (event.type === 'link' && state.selected.length > 0) {
        next = { kind: 'linking', scan: state.scan, selected: state.selected };
    }
    if (event.type === 'back') {
        next = { invalid: null, kind: 'choose', path: state.scan.path };
    }
    return next;
}

function fromLinking(
    state: Extract<LinkCheckouts, { kind: 'linking' }>,
    event: LinkCheckoutsEvent
) {
    let next: LinkCheckouts = state;
    if (event.type === 'linked') {
        next = { kind: 'linked', outcomes: event.outcomes };
    }
    if (event.type === 'failed') {
        next = {
            back: { kind: 'results', scan: state.scan, selected: state.selected },
            kind: 'failed',
            message: event.message,
        };
    }
    return next;
}

export type CheckoutLink =
    | { kind: 'linkable'; selectable: true }
    | { kind: 'adds-to-server'; selectable: true }
    | { kind: 'already-linked'; selectable: false }
    | { kind: 'conflict'; path: string; selectable: false; what: 'Haus clone' | 'linked checkout' }
    | { kind: 'not-on-server'; selectable: false };

export function checkoutLink(checkout: RepoScanCheckout, canAddToServer: boolean) {
    let link: CheckoutLink = { kind: 'linkable', selectable: true };
    if (checkout.deviceFolder) {
        link =
            checkout.deviceFolder.path === checkout.path
                ? { kind: 'already-linked', selectable: false }
                : {
                      kind: 'conflict',
                      path: checkout.deviceFolder.path,
                      selectable: false,
                      what:
                          checkout.deviceFolder.kind === 'haus-clone'
                              ? 'Haus clone'
                              : 'linked checkout',
                  };
    } else if (!checkout.onServer) {
        link = canAddToServer
            ? { kind: 'adds-to-server', selectable: true }
            : { kind: 'not-on-server', selectable: false };
    }
    return link;
}

export function checkoutLinkText(link: CheckoutLink) {
    switch (link.kind) {
        case 'linkable':
            return null;
        case 'adds-to-server':
            return 'New to Haus';
        case 'already-linked':
            return 'Already linked';
        case 'conflict':
            return `This device already has a ${link.what} of it at ${link.path}`;
        case 'not-on-server':
            return 'Not on this Server. An Owner or Admin adds it.';
    }
}

export function checkoutFolderName(path: string, scannedPath: string) {
    const prefix = scannedPath.endsWith('/') ? scannedPath : `${scannedPath}/`;
    return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

export function linkOutcomeText(outcome: RepoLinkOutcome) {
    switch (outcome.status) {
        case 'linked':
            return outcome.addedToServer ? 'Linked and added to Haus' : 'Linked';
        case 'unchanged':
            return 'Already linked';
        case 'refused':
            return outcome.message;
    }
}
