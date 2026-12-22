'use strict';

const { appWindowOf } = require('./trusted-renderer.cjs');
const { describeOpFailure, parseJsonArray, runOp, unavailable } = require('./onepassword-cli.cjs');

const excludedVaultNames = new Set(['employee', 'personal', 'private', 'shared']);

const categoryFields = { API_CREDENTIAL: 'credential', LOGIN: 'password', PASSWORD: 'password' };

const isOpId = (value) => typeof value === 'string' && /^[a-z0-9]{8,64}$/.test(value);
const maxItems = 200;

const secondaryFieldTypes = new Set(['CONCEALED', 'STRING']);
const maxSecondaryFieldsPerItem = 20;
const maxSecondaryFields = 800;
const secondaryFieldConcurrency = 8;

function registerOnePassword({ appUrl, BrowserWindow, ipcMain, run = runOp }) {
    const assertAppWindow = (event) =>
        appWindowOf(event, {
            appUrl,
            BrowserWindow,
            message: 'Only a Haus window can connect 1Password.',
        });

    ipcMain.handle('desktop:1password:vaults', (event) => {
        assertAppWindow(event);
        return listVaults(run);
    });
    ipcMain.handle('desktop:1password:items', (event, request) => {
        assertAppWindow(event);
        return listItems(run, request);
    });
    ipcMain.handle('desktop:1password:create-service-account', (event, request) => {
        assertAppWindow(event);
        return createServiceAccount(run, request);
    });
}

async function listVaults(run) {
    try {
        const accounts = parseJsonArray(await run(['account', 'list', '--format', 'json']));
        const account = accounts.find((candidate) => typeof candidate?.url === 'string')?.url;
        if (!account) {
            return unavailable('no-account', 'Sign in to the 1Password app, then try again.');
        }
        const vaults = filterVaults(
            parseJsonArray(await run(['vault', 'list', '--account', account, '--format', 'json']))
        );
        return { account, status: 'ok', vaults };
    } catch (error) {
        return describeOpFailure(error);
    }
}

async function listItems(run, request) {
    const account = typeof request?.account === 'string' ? request.account : '';
    const vaultId = typeof request?.vaultId === 'string' ? request.vaultId : '';
    if (!(isAccount(account) && isOpId(vaultId))) {
        return unavailable('invalid-request', 'Choose a vault again.');
    }
    try {
        const { items, secondaryFields } = await readItems(run, account, vaultId);
        return { items, secondaryFields, status: 'ok' };
    } catch (error) {
        return describeOpFailure(error);
    }
}

async function createServiceAccount(run, request) {
    const account = typeof request?.account === 'string' ? request.account : '';
    const vault = request?.vault;
    if (!(isAccount(account) && isOpId(vault?.id) && isGrantableVaultName(vault?.name))) {
        return unavailable('invalid-request', 'Choose a vault again.');
    }
    const name = serviceAccountName(request?.computerName, vault);
    try {
        const { items, secondaryFields } =
            request.use === 'browser'
                ? { items: [], secondaryFields: [] }
                : await readItems(run, account, vault.id);
        const current = parseJsonArray(
            await run(['vault', 'list', '--account', account, '--format', 'json'])
        ).filter((entry) => entry?.name === vault.name);
        if (current.length !== 1 || current[0].id !== vault.id) {
            return unavailable('invalid-request', 'Choose a uniquely named vault again.');
        }
        const token = (
            await run([
                'service-account',
                'create',
                name,
                '--account',
                account,
                '--vault',
                `${vault.name}:read_items`,
                '--raw',
            ])
        ).trim();
        if (!/^ops_[A-Za-z0-9+/=_-]{20,}$/.test(token)) {
            return unavailable(
                'unexpected-output',
                '1Password did not return a service account token.'
            );
        }
        return { items, secondaryFields, serviceAccountName: name, status: 'ok', token };
    } catch (error) {
        return describeOpFailure(error);
    }
}

async function readItems(run, account, vaultId) {
    const items = toSecretItems(
        parseJsonArray(
            await run([
                'item',
                'list',
                '--vault',
                vaultId,
                '--account',
                account,
                '--format',
                'json',
            ])
        )
    );
    const secondaryFields = await readSecondaryFields(run, account, vaultId, items);
    return { items, secondaryFields };
}

async function readSecondaryFields(run, account, vaultId, items) {
    const perItem = await mapWithConcurrency(items, secondaryFieldConcurrency, async (item) => {
        try {
            const entry = JSON.parse(
                await run([
                    'item',
                    'get',
                    item.id,
                    '--vault',
                    vaultId,
                    '--account',
                    account,
                    '--format',
                    'json',
                ])
            );
            return toSecondaryFields(item.id, item.field, entry?.fields);
        } catch {
            return [];
        }
    });
    return perItem.flat().slice(0, maxSecondaryFields);
}

function toSecondaryFields(itemId, primaryFieldId, fields) {
    return (Array.isArray(fields) ? fields : [])
        .filter(
            (f) =>
                secondaryFieldTypes.has(f?.type) &&
                f?.purpose !== 'NOTES' &&
                f?.id !== primaryFieldId &&
                typeof f?.id === 'string' &&
                f.id.length > 0 &&
                typeof f?.value === 'string' &&
                f.value.length > 0 &&
                typeof f?.label === 'string' &&
                f.label.trim().length > 0
        )
        .slice(0, maxSecondaryFieldsPerItem)
        .map((f) => ({ fieldId: f.id, itemId, label: f.label.trim().slice(0, 100) }));
}

async function mapWithConcurrency(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    async function worker() {
        while (next < items.length) {
            const index = next;
            next += 1;
            results[index] = await fn(items[index]);
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}

function toSecretItems(entries) {
    return entries
        .flatMap((entry) => {
            const field = categoryFields[entry?.category];
            const title = typeof entry?.title === 'string' ? entry.title.trim().slice(0, 200) : '';
            return field && isOpId(entry?.id) && title ? [{ field, id: entry.id, title }] : [];
        })
        .slice(0, maxItems);
}

function filterVaults(vaults) {
    return vaults
        .filter((vault) => isOpId(vault?.id) && isGrantableVaultName(vault?.name))
        .map((vault) => ({ id: vault.id, name: vault.name.trim() }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

function isAccount(value) {
    return /^[a-z0-9.-]{1,253}$/i.test(value);
}

function isGrantableVaultName(name) {
    return (
        typeof name === 'string' &&
        name.trim().length > 0 &&
        name.length <= 200 &&
        /^[^:,\n]+$/.test(name) &&
        !excludedVaultNames.has(name.trim().toLowerCase())
    );
}

function serviceAccountName(computerName, vault) {
    const label =
        typeof computerName === 'string'
            ? computerName
                  .replaceAll(/[^A-Za-z0-9 ._-]/g, '')
                  .trim()
                  .slice(0, 60)
            : '';
    const date = new Date().toISOString().slice(0, 10);
    const suffix = vault ? ` ${vault.name.slice(0, 23)} ${crypto.randomUUID().slice(0, 8)}` : '';
    return `Haus Computer ${label || 'Secrets'} ${date}${suffix}`;
}

module.exports = {
    createServiceAccount,
    filterVaults,
    listItems,
    listVaults,
    registerOnePassword,
    serviceAccountName,
    toSecondaryFields,
    toSecretItems,
};
