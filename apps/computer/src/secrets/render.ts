import type { ComputerSecretItem, OnePasswordItem, OnePasswordSecondaryField } from '@haus/api';
import { keychainItemNotFoundExitCode, securityPath } from './keychain.ts';
import { secretsRuntimePlugin } from './runtime.ts';

export interface SecretBinding extends ComputerSecretItem {
    reference: string;
}

const reservedNames = new Set(['HAUS_OP_TOKEN', 'HOME', 'PATH', 'PWD', 'SHELL', 'TMPDIR', 'USER']);

export function secretBindings(
    vaultId: string,
    items: readonly OnePasswordItem[],
    secondaryFields: readonly OnePasswordSecondaryField[] = []
) {
    const taken = new Set<string>();
    const bindings: SecretBinding[] = [];
    const titlesById = new Map<string, string>();
    for (const item of [...items].sort((a, b) => a.title.localeCompare(b.title))) {
        const envName = uniqueName(envNameForTitle(item.title), taken);
        taken.add(envName);
        titlesById.set(item.id, item.title);
        bindings.push({
            envName,
            reference: `op://${vaultId}/${item.id}/${item.field}`,
            title: item.title.trim().slice(0, 200) || item.id,
        });
    }
    const secondary = secondaryFields
        .flatMap((field) => {
            const title = titlesById.get(field.itemId);
            return title ? [{ field, title }] : [];
        })
        .sort(
            (a, b) => a.title.localeCompare(b.title) || a.field.label.localeCompare(b.field.label)
        );
    for (const { field, title } of secondary) {
        const envName = uniqueName(envNameForTitle(`${title} ${field.label}`), taken);
        taken.add(envName);
        bindings.push({
            envName,
            reference: `op://${vaultId}/${field.itemId}/${field.fieldId}`,
            title,
        });
    }
    return bindings.slice(0, 200);
}

export function envNameForTitle(title: string) {
    const base = title
        .normalize('NFKD')
        .toUpperCase()
        .replaceAll(/[^A-Z0-9]+/g, '_')
        .replaceAll(/^_+|_+$/g, '')
        .slice(0, 100);
    const name = /^[0-9]/.test(base) ? `_${base}` : base || 'SECRET';
    return reservedNames.has(name) ||
        name.startsWith('HAUS_OP_TOKEN_') ||
        name.startsWith('VARLOCK_')
        ? `OP_${name}`
        : name;
}

function tokenName(index: number) {
    return index === 0 ? 'HAUS_OP_TOKEN' : `HAUS_OP_TOKEN_${index}`;
}

export function renderSecretsSchema(
    bindings: readonly SecretBinding[],
    extra: readonly (readonly SecretBinding[])[] = []
) {
    return [
        '# Managed by Haus Computer. Regenerated on connect and refresh; edits are overwritten.',
        `# @plugin(${secretsRuntimePlugin})`,
        ...(extra.length
            ? [bindings, ...extra].map(
                  (_, i) => `# @initOp(id=v${i}, token=$${tokenName(i)}, allowAppAuth=false)`
              )
            : ['# @initOp(token=$HAUS_OP_TOKEN, allowAppAuth=false)']),
        '# @defaultSensitive=true',
        '# @defaultRequired=false',
        '# ---',
        '',
        ...[bindings, ...extra].flatMap((group, i) => [
            '# @type=opServiceAccountToken @sensitive @internal',
            `${tokenName(i)}=`,
            '',
            ...group.map(
                (binding) =>
                    `${binding.envName}=op(${extra.length ? `v${i}, ` : ''}"${binding.reference}")`
            ),
            '',
        ]),
    ].join('\n');
}

export function renderSecretsWrapper(input: {
    accounts: readonly string[];
    bindings: readonly SecretBinding[];
    keychainPath: string;
    schemaDir: string;
    securityPath?: string;
    service: string;
    varlockPath: string;
}) {
    const names = input.bindings.map((binding) => shellQuote(binding.envName)).join(' ');
    return [
        '#!/bin/sh',
        "# Managed by Haus Computer: runs a command with this Computer's 1Password vault secrets.",
        '# Usage: haus-secrets -- <command> [args...]    List names: haus-secrets --list',
        'if [ "$1" = "--list" ]; then',
        names ? `    printf '%s\\n' ${names}` : '    :',
        '    exit 0',
        'fi',
        ...(input.accounts.length
            ? []
            : ['echo "No vault allows command-line secrets on this Computer." >&2', 'exit 78']),
        ...input.accounts.flatMap((account, i) => [
            `token=$(${shellQuote(input.securityPath ?? securityPath)} find-generic-password -s ${shellQuote(input.service)} -a ${shellQuote(account)} -w ${shellQuote(input.keychainPath)} 2>/dev/null)`,
            'code=$?',
            `if [ "$code" -eq ${keychainItemNotFoundExitCode} ]; then`,
            `    echo "haus-secrets: this Computer has no 1Password connection. Ask the Server Owner to connect one in Computer settings." >&2`,
            '    exit 78',
            'elif [ "$code" -ne 0 ]; then',
            `    echo "haus-secrets: this Computer's Keychain is locked, so the 1Password token cannot be read. Someone must log in on the Computer to unlock it." >&2`,
            '    exit 78',
            'fi',
            `export ${tokenName(i)}="$token" VARLOCK_TELEMETRY_DISABLED=1`,
        ]),
        'unset code token __VARLOCK_ENV',
        `exec ${shellQuote(input.varlockPath)} run --path ${shellQuote(`${input.schemaDir}/`)} --inject vars "$@"`,
        '',
    ].join('\n');
}

function uniqueName(name: string, taken: ReadonlySet<string>) {
    if (!taken.has(name)) {
        return name;
    }
    let index = 2;
    while (taken.has(`${name}_${index}`)) {
        index += 1;
    }
    return `${name}_${index}`;
}

function shellQuote(value: string) {
    return `'${value.replaceAll("'", `'"'"'`)}'`;
}
