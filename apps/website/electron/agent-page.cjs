'use strict';

const { browserUrl } = require('./browser-url.cjs');

function snapshot(interactive, base) {
    const candidates = document.querySelectorAll(
        'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=tab],[role=checkbox],[contenteditable=true]'
    );
    const rows = [];
    const refs = new Map();
    let count = base;
    for (const el of candidates) {
        if (!el.checkVisibility({ visibilityProperty: true }) || !el.getClientRects().length) {
            continue;
        }
        const ref = '@e' + ++count;
        refs.set(ref, el);
        const role = el.getAttribute('role') || el.type || el.localName;
        const label =
            el.getAttribute('aria-label') ||
            el.labels?.[0]?.innerText ||
            el.innerText ||
            el.placeholder ||
            el.title ||
            el.querySelector('img')?.alt ||
            '';
        rows.push(
            ref +
                ' ' +
                role +
                ' ' +
                label.trim().replace(/\s+/gu, ' ').slice(0, 150) +
                (el.disabled ? ' [disabled]' : '')
        );
        if (rows.length === 250) {
            break;
        }
    }
    globalThis.pageRefs = refs;
    return [document.title, location.origin, ...rows, interactive ? '' : document.body.innerText]
        .join('\n')
        .slice(0, 18000);
}

function act(command, ref, value) {
    const el = globalThis.pageRefs?.get(ref);
    if (!el?.isConnected || el.disabled || !el.checkVisibility({ visibilityProperty: true })) {
        throw new Error('Take a fresh snapshot and use a visible reference.');
    }
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    if (command === 'click') {
        el.click();
        return 'Clicked ' + ref;
    }
    if (el.type === 'password' || el.type === 'file' || el.readOnly) {
        throw new Error('This field needs a handoff.');
    }
    if (
        !(
            el instanceof HTMLInputElement ||
            el instanceof HTMLTextAreaElement ||
            el.isContentEditable
        )
    ) {
        throw new Error('Choose an editable field.');
    }
    el.focus();
    if (command === 'fill') {
        if (el.isContentEditable) {
            el.textContent = '';
        } else {
            el.value = '';
        }
    }
    if (el.isContentEditable) {
        document.execCommand('insertText', false, value);
    } else {
        el.value += value;
        el.dispatchEvent(
            new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value })
        );
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return 'Edited ' + ref;
}

function runInPage(contents, fn, ...args) {
    const values = args.map((value) => JSON.stringify(value)).join(',');
    return contents.executeJavaScriptInIsolatedWorld(
        1001,
        [{ code: '(' + fn.toString() + ')(' + values + ')' }],
        true
    );
}

function readValue(contents, ref) {
    if (ref === 'title') {
        return contents.getTitle();
    }
    if (ref === 'url') {
        return contents.getURL().split(/[?#]/u)[0];
    }
    if (ref === 'text') {
        return runInPage(contents, () => document.body.innerText.slice(0, 18000));
    }
    throw new Error('Use get title, get url or get text.');
}

async function runPageCommand(contents, args, referenceBase) {
    const [command, ref, value] = args;
    switch (command) {
        case 'open':
        case 'navigate':
        case 'goto':
            await contents.loadURL(browserUrl(ref)).catch(() => {
                throw new Error(
                    'The page could not load in the Haus browser. Check the address and site restrictions.'
                );
            });
            return contents.getTitle() + ' (' + new URL(contents.getURL()).origin + ')';
        case 'snapshot':
            return runInPage(
                contents,
                snapshot,
                args.includes('-i') || args.includes('--interactive'),
                referenceBase
            );
        case 'read':
            return runInPage(contents, () => document.body.innerText.slice(0, 18000));
        case 'click':
        case 'fill':
        case 'type':
            return runInPage(contents, act, command, ref, value ?? '');
        case 'get':
            return readValue(contents, ref);
        case 'press':
            if (
                [
                    'Enter',
                    'Escape',
                    'Tab',
                    'ArrowUp',
                    'ArrowDown',
                    'ArrowLeft',
                    'ArrowRight',
                    'Backspace',
                ].includes(ref)
            ) {
                contents.sendInputEvent({ type: 'keyDown', keyCode: ref });
                contents.sendInputEvent({ type: 'keyUp', keyCode: ref });
                return 'Pressed ' + ref;
            }
            break;
        case 'scroll':
            return runInPage(
                contents,
                (delta) => {
                    window.scrollBy(0, delta);
                    return 'Scrolled';
                },
                (ref === 'up' ? -1 : 1) * Math.min(4000, Number(value) || 600)
            );
        case 'back':
            contents.navigationHistory.goBack();
            return 'Back';
        case 'forward':
            contents.navigationHistory.goForward();
            return 'Forward';
        case 'reload':
            contents.reload();
            return 'Reloading';
        default:
            break;
    }
    throw new Error(
        'Haus browser supports open, snapshot, read, click, fill, type, press, scroll, back, forward, reload, get title, get url and handoff.'
    );
}
module.exports = { runPageCommand };
